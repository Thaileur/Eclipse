# Boutique e-commerce automatisée

## Fonctions incluses
- Catalogue de démonstration et panier.
- Prix vérifiés côté serveur (le navigateur ne choisit jamais les prix).
- Paiement hébergé par Stripe Checkout : le site ne collecte pas les numéros de carte.
- Webhook Stripe signé pour confirmer les paiements.
- Enregistrement des commandes dans SQLite.
- Mise à jour du stock après confirmation de paiement.

## Installation
1. Installe Node.js (version LTS).
2. Dans le dossier du projet, lance `npm install`.
3. Copie `.env.example` vers `.env`.
4. Ajoute une clé Stripe **de test** (`sk_test_...`) dans `.env`.
5. Lance `npm start`, puis ouvre `http://localhost:3000`.

## Webhook en local
Avec Stripe CLI, transfère les événements vers `http://localhost:3000/api/stripe-webhook`, puis copie le secret `whsec_...` fourni dans `.env` comme `STRIPE_WEBHOOK_SECRET`.
Événement à écouter : `checkout.session.completed`.

## Personnalisation
Modifie le tableau `products` dans `server.js`. Les prix sont en centimes : 1990 = 19,90 €. Pour un vrai catalogue, remplace ensuite ce tableau par une base de données et ajoute une interface d'administration sécurisée.

## Avant toute mise en production
- Ne publie jamais `.env` ni une clé `sk_...` sur GitHub.
- GitHub Pages ne peut pas exécuter ce serveur Node : déploie-le sur un hébergeur Node et configure `BASE_URL`, les variables Stripe et le webhook HTTPS.
- L'endpoint `/api/orders` est volontairement une démonstration non protégée : supprime-le ou ajoute une authentification administrateur avant publication.
- SQLite convient à une démo ou un petit prototype ; utilise une base persistante adaptée à l'hébergeur.
- Ajoute livraison, taxes, politique de remboursement, CGV, confidentialité, gestion des retours et emails transactionnels selon ton pays.
- Teste les paiements en mode test avant toute activation du mode réel.

Un compte Stripe et la mise en vente réelle peuvent être soumis à des conditions d'âge et à des obligations légales. Si tu es mineur, demande à un parent ou représentant légal de gérer le compte et la mise en production. Ne cherche pas à contourner les règles de Stripe.
