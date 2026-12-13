# نجاتي أب

تطبيق شات ومكالمات صوت/فيديو عربي RTL، بيشتغل من المتصفح (PWA) — من غير أي خدمة مدفوعة.

**اللينك:** https://vet-m-agent.github.io/nagaty/

## البنية

```
index.html            هيكل الصفحة + manifest + service worker
manifest.webmanifest  PWA (fullscreen, portrait, scope /nagaty/)
sw.js                 كاش الـshell
css/app.css           كل التنسيقات (ثيم واتساب داكن، RTL)
js/app.js             التطبيق: الهوية، الشاشات، التابات، المكالمات، الشيتات
js/store.js           التخزين المحلي (localStorage)
js/net.js             النقل: PeerJS على البروكر العام + STUN/TURN مجاني
js/chat.js            شاشة المحادثة
js/call.js            شاشة المكالمة
js/games.js           ركن الترفيه: تشغيل ألعاب هنجمة بين الطرفين
js/gamesview.js       رسم شاشة اللعبة
js/games/*.js         ألعاب هنجمة (إكس أو، دومينو، سلم وتعبان، لودو، شطرنج)
js/ui.js              أدوات واجهة (h, أيقونات، تنسيق وقت، توست، شيت)
vendor/peerjs.min.js  مكتبة PeerJS (MIT)
vendor/chess.js       مكتبة الشطرنج (MIT)
icons/                أيقونات PWA
```

## الهوية والأمان

- الهوية = الاسم + كود بيتفق عليه الطرفين. الـpeer id = `sha256("nagaty1|اسم|كود")`،
  يعني اللي معاه الكود بس هو اللي يقدر يوصل. الكود نفسه مابيتبعتش على الشبكة.
- بلوك لأي طرف + قايمة طلبات مرفوضة + إعداد «مين يقدر يفتح محادثة».
- الرسايل والمكالمات P2P مشفّرة (DTLS-SRTP) ومش بتتخزن على سيرفر.

## النشر

```bash
./deploy.sh "رسالة الكوميت"
```

السكربت بيزوّد رقم البيلد في `index.html` و`sw.js`، بيعمل كوميت، وبيpush بـdeploy key
خاص بالريبو (`~/.ssh/nagaty_deploy`). GitHub Pages بيبني من فرع `main` / (root).

## الحالة

- شغال: الواجهة، التابات، الشات P2P، مكالمات صوت وفيديو، الألعاب، البلوك، PWA.
- مخطط: نقل التخزين والإشارات إلى Firebase (Auth + Firestore) عشان الرسايل تفضل
  موجودة بعد قفل التطبيق ويبقى فيه تاريخ محادثات — مستني مشروع Firebase على
  حساب yamalfresh7@gmail.com.
