# Just Under: setup guide

You need a free Google account and a free GitHub account. Use a shared camp email for both.
Menu names on these sites change now and then, so look for the closest match.

## 1. Try it on one computer (no accounts)

1. Unzip the folder and double-click `index.html`. Chrome or Edge works best.
2. Click **Host a game**.
3. Click **Open a test player** once for each team, and turn on **Game screen**.

This is practice mode. Phones can't join yet.

## 2. Set up Firebase (carries messages between devices)

1. Go to https://console.firebase.google.com and create a project. You can turn Analytics off.
2. Open **Realtime Database** and create a database. Choose **locked mode**. (Realtime Database, not Firestore.)
3. Open the database's **Rules** tab. Delete what's there, paste in everything from `database.rules.json`, and click **Publish**.
4. Open **Authentication**, then **Sign-in method**. Turn on **Email/Password** and **Anonymous**.
5. In Authentication, open **Users** and add one user. This email and password is your host sign-in.
6. Open **Project settings**, scroll to **Your apps**, and add a **Web** app (the `</>` icon). Skip Firebase Hosting.
7. Firebase shows a `firebaseConfig` block. Copy its values into `firebase-config.js`, between the matching quotes, and save.
   Make sure `databaseURL` is filled in. If it's missing, copy the address shown at the top of the Realtime Database page.

Never put your host password in any file.

## 3. Put it online with GitHub Pages

1. Go to https://github.com and create a new **public** repository, for example `camp-game`.
2. Choose **uploading an existing file**, drag in all the files from this folder (the files, not the folder), and commit.
3. Open **Settings**, then **Pages**. Under **Branch**, pick `main` and `/ (root)`, and save.
4. After a minute or two, your address appears: `https://YOURNAME.github.io/camp-game/`

Bookmark the control panel: `https://YOURNAME.github.io/camp-game/?host`

## 4. Running a game

1. Open the bookmark on the host computer and sign in.
2. Set your TV or projector to **extend** the desktop, not mirror it, so players can't see the answers.
3. Turn on **Game screen**. In Chrome or Edge, **Find connected displays** lists each display with its own switch.
4. Players scan the QR code and pick their name.
5. Press the big blue button. It always shows the next step. The other buttons let you go out of order.

Do one full test at camp, on the real Wi-Fi and devices, before game day.

## Good to know

- **Sound** comes from the host computer. If it should come from the TV instead, change **Play sound from** in Settings, then click the game screen once.
- **Wrong answer entered?** Use **Take back answer**, edit it, and reveal it again.
- **Broken tablet?** Click **Enter** on that team to type their points or guess. **Free seat** lets another device take over.
- **Backups:** questions save to your account. **Manage sets > Save to a file** makes an extra copy.
- **Run one control panel at a time.** Two open at once will conflict.
