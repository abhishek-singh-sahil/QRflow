# Database Setup (MongoDB Atlas & Mongoose)

QRFlow uses **MongoDB Atlas** with **Mongoose ODM** (`backend/src/models/`) and relies on replica set multi-document ACID transactions (`session.withTransaction`).

## 1. MongoDB Atlas Cluster Setup

1. Create a cluster in [MongoDB Atlas](https://www.mongodb.com/atlas) (M0 Free Tier or higher — all Atlas clusters run as replica sets with transaction support).
2. Under **Database Access**, create a dedicated database user with **readWrite** access restricted to the `qrflow` database (least privilege).
3. Under **Network Access**, restrict IP access to your backend host (e.g., Render outbound IPs or VPC peering).
4. Copy the SRV connection string into `backend/.env` as `MONGODB_URI`:

```env
MONGODB_URI=mongodb+srv://qrflow_app:<password>@<cluster>.mongodb.net/qrflow?retryWrites=true&w=majority
```

## 2. Local Development Replica Set

If running MongoDB locally instead of MongoDB Atlas, start `mongod` with a replica set so transactions work:

```bash
mongod --replSet rs0 --dbpath ./data/db
mongosh --eval "rs.initiate()"
```

Then set:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/qrflow?replicaSet=rs0
```

## 3. Mongoose Models & Indexes

All 13+ collections are modeled in `backend/src/models/`:
- `User`, `EmailVerificationToken` (TTL on `expiresAt`), `PasswordResetToken` (TTL on `expiresAt`)
- `Business`, `BusinessMembership` (unique `{ userId, businessId }`), `BusinessLocation` (unique `{ businessId, code }`)
- `Session` (TTL on `expiresAt`)
- `Form` (embedded `FormFieldSchema` subdocuments + `publishedSchema`), `FormField`, `QRCode`
- `Submission` (partial unique `{ formId, idempotencyKey }`), `GoogleIntegration`, `SpreadsheetConnection`, `SyncJob`, `AuditLog`

## 4. Backups & Recovery

- On MongoDB Atlas M10+, enable **Continuous Cloud Backup** with point-in-time recovery.
- For manual snapshots, use `mongodump` / `mongorestore`:

```bash
mongodump --uri="$MONGODB_URI" --archive="qrflow-$(date +%F).gz" --gzip
mongorestore --uri="$MONGODB_URI" --archive="qrflow-YYYY-MM-DD.gz" --gzip
```
