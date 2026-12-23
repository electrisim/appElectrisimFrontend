# Deployment Guide - Environment Switching

## What Changed

Your app now automatically detects whether it's running in **development** or **production**:

- **Development**: `http://127.0.0.1:5501` → Uses VSCode dev tunnel backend
- **Production**: `https://app.electrisim.com` → Uses Railway backend

## Configuration Files Updated

### Backend (`appElectrisimBackend`)
- ✅ `app.py` - Reads PORT and CORS from environment
- ✅ `railway.toml` - Railway configuration
- ✅ `.gitignore` - Ignores temp files

### Frontend (`appElectrisim`)  
- ✅ `config/environment.js` - Environment detection
- ✅ `src/main/webapp/js/electrisim` — Electrisim scripts (minified in deploy via `npm run minify`)

## How to Deploy Changes

### Step 1: Minify Frontend Code

`npm run minify` runs Terser on the listed Electrisim `.js` files in place. Commit **readable** sources first; the minified output overwrites those files until you restore from git.

```bash
cd C:\Users\DELL\.vscode\appElectrisim\appElectrisim
npm run minify
npm run stamp-modules
```

`npm run stamp-modules` (scripts/stamp-module-imports.js) puts a version stamp, `?v=<hash>`, on every literal import of a local module: the hash covers that module and everything it imports. A module that changed, or imports one that changed, then gets a new URL, so browsers with the old copy in their 4 h cache, or still loaded in an open page, fetch the new one instead of failing with "does not provide an export named ...". Run it after any change to a module and after `npm run minify`; `npm test` fails when a stamp is out of date.

The same command writes the preload block of `index.html`: one link for every script the editor runs at startup (the lists in `js/electrisim/boot/appLoader.js`) and every module they import, so the browser fetches them all at once. To load another module at startup, add it to `electrisimScripts` in the loader and run the command.

Stamped files are cached for a year (`_headers`), because a changed file gets a new URL. A file without a stamp must not get such a rule.

### Step 2: Commit & Push Frontend

```bash
cd C:\Users\DELL\.vscode\appElectrisim\appElectrisim
git add .
git commit -m "Add environment auto-detection for dev/prod"
git push
```

Frontend will auto-deploy from GitHub!

### Step 3: Commit & Push Backend

```bash
cd C:\Users\DELL\.vscode\appElectrisimBackend\appElectrisimBackend
git add .
git commit -m "Configure for Railway deployment with environment support"
git push
```

### Step 4: Deploy Backend to Railway

1. Go to https://railway.app
2. Click "New Project" → "Deploy from GitHub repo"
3. Select `appElectrisimBackend` repository
4. Railway will auto-detect and deploy!
5. Get your Railway URL (e.g., `https://web-production-e2ade.up.railway.app`)

### Step 5: Update Frontend Config (if Railway URL changes)

If your Railway URL is different, update `environment.js`:

```javascript
production: {
  backendUrl: 'https://YOUR-RAILWAY-URL.up.railway.app',
  // ...
}
```

Then run `npm run minify` again and push.

## Testing

### Test Development Mode
1. Open `http://127.0.0.1:5501/src/main/webapp/index.html`
2. Check browser console - should show: "Using API URL: https://03dht3kc-5000.euw.devtunnels.ms"
3. Run a simulation - should hit your dev tunnel

### Test Production Mode
1. Open `https://app.electrisim.com`
2. Check browser console - should show: "Using API URL: https://web-production-e2ade.up.railway.app"
3. Run a simulation - should hit Railway

## Environment Variables (Optional)

You can override CORS origins in Railway:

**Railway Dashboard → Your Service → Variables**:
```
CORS_ORIGINS=https://app.electrisim.com,https://www.electrisim.com
```

## Auto-Deploy Summary

✅ **Backend**: Push to GitHub → Railway auto-deploys  
✅ **Frontend**: Push to GitHub → Your frontend host auto-deploys

No manual switching needed - environment is detected automatically! 🎉

## Useful Commands

```bash
# Minify frontend code
npm run minify
```

To recover unminified sources after minifying, use `git checkout -- <path>` (or your previous commit) for the files under `src/main/webapp/js/electrisim/` that the minify script updates.

## Cost Monitoring

Railway costs ~$5/month for your backend. Monitor usage in Railway dashboard.

