# Bringing the store back from a backup

Use this if the database is lost or badly damaged. For a mistake made in the last few hours,
Neon's own history (Neon website > your project > Restore) is quicker.

## 1. Get the backup file
Admin > Settings > **Download backup**. Keep the newest one in Google Drive.

## 2. Make a new, empty database
1. Go to neon.tech and open your account.
2. Create a **new project** (any name, region close to Pakistan, such as Singapore).
3. Copy its **connection string**. It starts with `postgresql://`.

## 3. Load the backup into it
On the computer with this project, in PowerShell inside the project folder:

```powershell
$env:RESTORE_DATABASE_URL = "paste-the-new-connection-string-here"
```

```powershell
npm run restore -- "C:\path\to\bellabare-backup-2026-12-04.json"
```

It lists each table as it copies it, then says **Done**.
It will refuse and change nothing if the database already has data, so it can never overwrite your live store.

## 4. Point the store at the new database
1. Vercel > your project > Settings > Environment Variables.
2. Set both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to the new connection string.
3. Deployments > the newest one > **Redeploy**.

## 5. Sign in again
Passwords are never stored in backups. Everyone, you included, uses **Forgot password?**:
- staff on the admin sign-in page
- customers on the account sign-in page

## Good to know
- Product photos stay in Vercel Blob, so they keep working.
- Orders placed after the backup was taken are not in it. Back up weekly, and before big changes.
