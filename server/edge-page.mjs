// The pilot page served by the room function itself: no hosting deploy, no
// Firebase sign-in, a synthetic token in the URL.
import { PILOT_JS, PILOT_CSS } from './pilot-bundle.mjs';

export const PILOT_HTML = `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>استيميشن — غرفة تجريبية</title>
<style>${PILOT_CSS}</style></head>
<body>
<main class="roomview">
  <div class="rg-hdr"><div class="rg-t">استيميشن</div></div>
  <div id="lobby" class="rg-area" style="padding:16px;display:flex;flex-direction:column;gap:10px">
    <label class="sn-info" for="name">اسمك</label>
    <input id="name" class="ab-inp" type="text" maxlength="24" autocomplete="off" placeholder="اكتب اسمك">
    <button id="create" class="btn wide" type="button">اعمل غرفة جديدة</button>
    <label class="sn-info" for="code">أو كود غرفة موجود</label>
    <input id="code" class="ab-inp" type="text" maxlength="8" autocomplete="off" placeholder="8 حروف وأرقام" dir="ltr">
    <button id="join" class="btn wide" type="button">ادخل الغرفة</button>
    <p id="share" class="sn-info" dir="ltr"></p>
  </div>
  <div id="ta" class="rg-area" hidden></div>
  <p id="status" class="sn-info" aria-live="polite"></p>
</main>
<script type="module" src="/pilot.js"></script>
</body></html>`;
