# Frontend Tontine Marché

Interface publique (site web) et application métier Angular.

## Déploiement de production depuis Jenkins

Utiliser un job Pipeline depuis Git sur `main`, avec le fichier `Jenkinsfile` de ce dépôt. Après la première exécution de la version mise à jour, ouvrir **Build with Parameters**. Activer `PUSH_DOCKER` et `DEPLOY_VPS`, puis choisir `BUILD_CONFIGURATION=production`. Par défaut, le déploiement est désactivé. Pour mettre à jour les deux applications, déployer le backend puis le frontend.

### Configuration initiale

- Agent Jenkins Linux avec Git, Docker, Bash, SSH et le plugin Credentials Binding. L’agent doit connaître la clé d’hôte SSH vérifiée de `tontine-marche.com` dans son fichier `known_hosts`.
- Utiliser les identifiants Jenkins `dockerhub-credentials` (utilisateur et jeton Docker Hub) et `ssh-server-credentials` (utilisateur SSH du VPS et clé privée utilisable en mode non interactif).
- Sur le VPS, le compte SSH doit pouvoir utiliser Docker Compose v2, Bash et flock, lire `/home/adminubuntu/OliveApps/docker-compose.yml` et `.env`, écrire dans ce dossier et télécharger les images Docker Hub. Le script cible la pile OliveApps déjà en service avec les noms `backend-tontine`, `frontend-tontine` et `postgres-tontine`. Conserver le même chemin de stockage des fichiers que sur le serveur actuel dans `TONTINE_UPLOAD_HOST_PATH`.
- Réserver les droits de modification du pipeline, de publication sur main et d’utilisation des identifiants aux administrateurs autorisés.

### Contrôles

Le job utilise le numéro de build et vérifie l’identifiant de l’image. Un verrou commun aux deux jobs empêche les redémarrages simultanés. Seul le service `frontend-tontine` est recréé. L’image est imposée pour cette exécution de Compose, même si le fichier du VPS utilise `latest`. Une commande Compose manuelle ultérieure réutilisera la version configurée sur le VPS.

Jenkins vérifie la page d’accueil et `/api/public/content` à travers le Nginx interne. En cas d’échec lors de l’activation, il tente de restaurer l’image précédente et marque le build en échec. La base n’est jamais restaurée automatiquement. Après succès, vérifier également l’accès public HTTPS.

## Démarrage

```bash
npm install
npm start
```

Ouvrir http://localhost:4200

Le backend doit tourner sur http://localhost:8081.
