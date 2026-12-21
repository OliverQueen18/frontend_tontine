import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgClass, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { CaisseOuverteService } from '../../core/services/caisse-ouverte.service';
import { Agence, CategorieDepense, Client, Depense, SensOperation } from '../../core/models/models';

@Component({
  selector: 'app-depenses',
  standalone: true,
  imports: [FormsModule, DatePipe, NgClass, RouterLink],
  templateUrl: './depenses.component.html',
  styleUrl: './depenses.component.scss'
})
export class DepensesComponent implements OnInit {
  agences = signal<Agence[]>([]);
  get superAdmin(): boolean { return this.auth.hasRole('SUPER_ADMIN'); }
  get gestion(): boolean { return this.auth.hasRole('SUPER_ADMIN', 'ADMIN_AGENCE'); }

  agenceNom(id: number): string {
    return this.agences().find(a => a.id === id)?.nom ?? '#' + id;
  }

  depenses = signal<Depense[]>([]);
  categories = signal<CategorieDepense[]>([]);
  clients = signal<Client[]>([]);
  showForm = false;
  form: Depense = this.empty();
  message = signal('');

  constructor(
    private api: ApiService,
    public auth: AuthService,
    public caisseOuverte: CaisseOuverteService
  ) {}

  get agenceId(): number | null {
    return this.auth.agenceId();
  }

  get caisseBloquee(): boolean {
    return this.caisseOuverte.isBlocked();
  }

  ngOnInit(): void {
    this.caisseOuverte.check().subscribe();
    if (this.superAdmin) this.api.getAgences().subscribe(a => this.agences.set(a));
    this.load();
  }

  load(): void {
    const agenceId = this.auth.hasRole('SUPER_ADMIN') ? null : this.auth.agenceId();
    this.api.getDepenses(agenceId).subscribe(d => this.depenses.set(d));
  }

  loadCategories(): void {
    const agenceId = this.form.agenceId;
    if (!agenceId) return;
    this.api.getCategoriesDepenses(agenceId, true).subscribe({
      next: cats => {
        if (this.form.agenceId !== agenceId) return;
        this.categories.set(cats);
        if (cats.length && !this.form.categorie) {
          this.form.categorie = cats[0].nom;
        }
      }
    });
  }

  loadClients(): void {
    const agenceId = this.form.agenceId;
    if (!agenceId) return;
    this.api.getClients(undefined, agenceId).subscribe(c => { if (this.form.agenceId === agenceId) this.clients.set(c); });
  }

  openCreate(): void {
    if (this.caisseBloquee) {
      this.message.set(this.caisseOuverte.messageBlocage);
      return;
    }
    this.form = this.empty();
    if (this.auth.agenceId()) this.form.agenceId = this.auth.agenceId()!;
    this.changerAgence();
    this.showForm = true;
  }

  changerAgence(): void {
    this.form.categorie = '';
    this.form.clientId = undefined;
    this.chargerFormulaire();
  }

  private chargerFormulaire(): void {
    this.categories.set([]);
    this.clients.set([]);
    this.loadCategories();
    this.loadClients();
  }

  modifier(d: Depense): void {
    this.form = { ...d };
    this.chargerFormulaire();
    this.showForm = true;
  }

  supprimer(d: Depense): void {
    if (!d.id || !confirm(`Supprimer définitivement l’opération n° ${d.id} de ${this.formatMontant(d.montant)} FCFA ?`)) return;
    this.api.supprimerDepense(d.id).subscribe({
      next: () => { this.message.set('Opération supprimée.'); this.load(); },
      error: err => this.message.set(err?.error?.message || 'Suppression impossible')
    });
  }

  annuler(d: Depense): void {
    if (!d.id) return;
    const motif = prompt(`Annuler l’opération n° ${d.id} de ${this.formatMontant(d.montant)} FCFA ? Le mouvement éventuel sera inversé dans la caisse du jour. Motif obligatoire (255 caractères maximum)`)?.trim();
    if (!motif) return;
    if (motif.length > 255) {
      this.message.set('Le motif dépasse 255 caractères.');
      return;
    }
    this.api.annulerDepense(d.id, motif).subscribe({
      next: () => { this.message.set('Opération annulée.'); this.load(); },
      error: err => this.message.set(err?.error?.message || 'Annulation impossible')
    });
  }

  onCategoryChange(): void {
    if (!this.selectedCategory()?.necessiteClient) {
      this.form.clientId = undefined;
    }
  }

  save(): void {
    const cat = this.selectedCategory();
    if (cat?.necessiteClient && !this.form.clientId) {
      this.message.set('Veuillez sélectionner un client pour cette catégorie');
      return;
    }
    if (!cat || !this.form.agenceId || !(this.form.montant > 0)) return;
    const request = this.form.id ? this.api.modifierDepense(this.form.id, this.form) : this.api.createDepense(this.form);
    request.subscribe({
      next: () => {
        this.showForm = false;
        this.message.set('Opération enregistrée');
        this.load();
      },
      error: err => this.message.set(err?.error?.message || 'Erreur')
    });
  }

  valider(d: Depense): void {
    if (!d.id) return;
    if (this.caisseBloquee) {
      this.message.set(this.caisseOuverte.messageBlocage);
      return;
    }
    this.api.validerDepense(d.id).subscribe({
      next: () => {
        this.message.set('Opération validée.');
        this.load();
      },
      error: err => this.message.set(err?.error?.message || 'Erreur')
    });
  }

  selectedCategory(): CategorieDepense | undefined {
    return this.categories().find(c => c.nom === this.form.categorie);
  }

  categoryByName(nom: string): CategorieDepense | undefined {
    return this.categories().find(c => c.nom === nom);
  }

  sensLabel(sens?: SensOperation): string {
    return sens === 'ENTREE' ? 'Entrée' : 'Sortie';
  }

  sensClass(sens?: SensOperation): string {
    return sens === 'ENTREE' ? 'sens-entree' : 'sens-sortie';
  }

  formatMontant(value: number | null | undefined): string {
    if (value == null) return '—';
    return new Intl.NumberFormat('fr-FR').format(value);
  }

  private empty(): Depense {
    return { agenceId: 0, categorie: '', montant: 0, observation: '' };
  }
}
