# Put MiniPOS on your VPS

The code goes **your PC → GitHub (private repo) → VPS**.
After the first setup, every update is two steps: run `push-to-github.bat` on your PC, then `bash deploy.sh` on the VPS.

These steps are for **aaPanel**. Notes for other panels are at the end.

---

## Part 1 — On your PC: put the project on GitHub (once)

1. Install **Git for Windows** if you don't have it: https://git-scm.com/download/win
2. On github.com, click **New repository**:
   - Name: `minipos`
   - Visibility: **Private**
   - Don't add a README, .gitignore or license, so the repository stays empty.
   - Click **Create repository** and copy the HTTPS URL, for example `https://github.com/yourname/minipos.git`.
3. In `C:\final_project_laravel`, double-click **`push-to-github.bat`**. It will:
   - build the frontend (`npm run build`)
   - ask for the repository URL the first time, and your name and email once
   - commit and push. The first push opens a GitHub sign-in window; sign in there.

What is **not** uploaded: `.env`, `vendor`, `node_modules`, the database (`database/database.sqlite`) and uploaded pictures (`public/uploads`).
The VPS gets its own database. Upload your KHQR image and product photos again in the VPS app.

---

## Part 2 — In aaPanel: prepare PHP (once)

1. **App Store** → install **PHP 8.3** (8.2 also works) and **Nginx**, if they aren't installed yet.
2. **App Store → PHP 8.3 → Setting**:
   - **Install extensions**: add **fileinfo**, which is needed for image uploads. Check that **sqlite3** / **pdo_sqlite** are on.
   - **Disabled functions**: remove **`putenv`**, **`proc_open`** and **`symlink`**. Composer and Laravel need them.
3. Open a **Terminal** in aaPanel, or use SSH, and check Composer:
   ```bash
   composer --version || (curl -sS https://getcomposer.org/installer | php && mv composer.phar /usr/local/bin/composer)
   ```

## Part 3 — Get the code onto the VPS (once)

The repository is private, so give the VPS a read-only **deploy key**:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/minipos -N ""
cat ~/.ssh/minipos.pub
```

Copy the line it prints. On GitHub, go to the repository → **Settings → Deploy keys → Add deploy key**, paste it and save. Leave "write access" off.

```bash
cat >> ~/.ssh/config <<'CFG'
Host github-minipos
    HostName github.com
    User git
    IdentityFile ~/.ssh/minipos
CFG

cd /www/wwwroot
git clone git@github-minipos:YOURNAME/minipos.git minipos
cd minipos
bash deploy.sh          # or: bash deploy.sh --demo   (adds the 16 sample products)
```

If `php` on the VPS is not version 8.2 or newer, point the script at aaPanel's PHP:
`PHP=/www/server/php/83/bin/php bash deploy.sh`

## Part 4 — In aaPanel: create the website (once)

1. **Website → Add site**
   - Domain: your **VPS IP address**, for example `123.45.67.89`
   - Root directory: `/www/wwwroot/minipos`
   - PHP version: **8.3**
   - Database: **none**. MiniPOS uses SQLite.
2. Open the site's **Settings**:
   - **Site directory → Running directory**: choose **`/public`** and click Save.
   - **Site directory**: **turn off "Anti-XSS attack (open_basedir)"**. Laravel needs to read files outside `/public`.
   - **URL rewrite**: choose **`laravel5`** and click Save.
3. aaPanel's own default site may already use the IP. If so, delete it or turn it off (Website → Default page / default site), so your IP opens MiniPOS.
4. **Security** (aaPanel firewall), and your VPS provider's firewall if it has one: make sure port **80** is open.

Open `http://YOUR_VPS_IP` and log in with **owner / password**.
**Change the password right away** (top-right menu → Change password), and also for `manager` and `staff` in **Users**.

---

## Updating later

```bash
# PC: double-click push-to-github.bat
# VPS:
cd /www/wwwroot/minipos && bash deploy.sh
```

`deploy.sh` runs `git pull`, `composer install`, the database migrations and the caches, then fixes the file permissions.
Your database, `.env` and uploaded pictures are kept.

## Backup

Everything is in two places. Copy them now and then:

```bash
cp /www/wwwroot/minipos/database/database.sqlite ~/minipos-backup-$(date +%F).sqlite
tar czf ~/minipos-uploads-$(date +%F).tar.gz -C /www/wwwroot/minipos/public uploads
```

aaPanel's **Cron** page can run the first line every night.

## If something goes wrong

| What you see | Fix |
|---|---|
| **500 error** | Run `tail -50 storage/logs/laravel.log`. Usually it's permissions: run `bash deploy.sh` again. |
| **"No input file specified"** or a blank page | Running directory isn't `/public`, or open_basedir is still on (Part 4, step 2). |
| **404 on every page except /** | The URL rewrite isn't set to `laravel5`. |
| **Composer: "putenv() has been disabled"** | Remove `putenv` / `proc_open` from PHP's disabled functions (Part 2). |
| **Image upload fails** | Install the PHP **fileinfo** extension and restart PHP. |
| **Missing PHP extension: …** | Install it in App Store → PHP → Install extensions. |
| **Old look after an update** | Press Ctrl+F5. Did `push-to-github.bat` finish the build step? |
| **Login says "Page expired" (419)** | `APP_URL` in `.env` must match the address you open. Then run `php artisan optimize`. |

## Other panels

- **CyberPanel / CloudPanel / HestiaCP**: same idea.
  - Make the site's document root `.../minipos/public`.
  - Use PHP 8.2+ with fileinfo, sqlite3 and pdo_sqlite.
  - Clone into the site folder and run `bash deploy.sh`.
  - Set `WEB_USER` to the site's system user, for example `WEB_USER=myuser bash deploy.sh`.
- **No panel (plain Nginx)**: `root /var/www/minipos/public;` plus `try_files $uri $uri/ /index.php?$query_string;` and use `WEB_USER=www-data`.

## Later: a domain with HTTPS

Point the domain's A record to the VPS IP and add it to the site in aaPanel. Then go to **SSL → Let's Encrypt**.
After that, set these two lines in `/www/wwwroot/minipos/.env` and run `php artisan optimize`:

```
APP_URL=https://pos.yourdomain.com
SESSION_SECURE_COOKIE=true
```
