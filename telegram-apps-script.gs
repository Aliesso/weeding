/**
 * Nişan saytı → Telegram şəkil və video göndəricisi (albom şəklində)
 * ------------------------------------------------------------
 * Qonaqların çəkdiyi şəkil və videolar bəy və gəlinin Telegram qrupuna düşür.
 * Bot tokeni burada — Google-un serverində qalır, saytın kodunda görünmür.
 * Drive istifadə olunmur: fayllar sadəcə Telegram-a ötürülür. Script yalnız sayları
 * (neçə şəkil, video, arzu və kim göndərib) yadda saxlayır — gecənin yekunu üçün.
 *
 * QURAŞDIRMA (bir dəfə):
 *
 *  A) BOT YARADIN
 *   1. Telegram-da @BotFather-i açın → /newbot yazın.
 *   2. Bota ad verin (məs. "Ayxan & Aytac şəkilləri"), sonra "bot" ilə bitən istifadəçi adı
 *      (məs. ayxan_aytac_nisan_bot).
 *   3. BotFather uzun bir token verəcək (123456789:AAE...). Onu aşağıda BOT_TOKEN-ə yazın.
 *
 *  B) QRUP YARADIN
 *   4. Telegram-da yeni qrup yaradın (məs. "Nişan şəkilləri"), bəy, gəlin və botu əlavə edin.
 *   5. Qrupa /start@botun_adı yazın (bot adi mesajları görmür).
 *
 *  C) SCRIPT-İ QURUN
 *   6. script.google.com → "New project" → bu faylın bütün məzmununu yapışdırın.
 *   7. BOT_TOKEN-i yazın, Ctrl+S.
 *   8. Yuxarıdakı funksiya siyahısından "findChatId" seçin → ▶ Run → icazə verin.
 *      Aşağıda "Execution log"-da qrupun ID-si görünəcək (mənfi rəqəm, məs. -1001234567890).
 *      Onu CHAT_ID-yə yazın, Ctrl+S.
 *   9. "testMessage" seçin → ▶ Run. Qrupa "✅ Nişan saytı qoşuldu!" mesajı gəlməlidir.
 *
 *  D) DEPLOY
 *  10. Deploy → New deployment → ⚙️ → Web app
 *        - Execute as:      Me
 *        - Who has access:  Anyone
 *      Deploy → icazə verin ("Advanced → Go to ... (unsafe)" — normaldır, öz scriptinizdir).
 *  11. Verilən "Web app URL"-i (https://script.google.com/macros/s/.../exec)
 *      index.html-də PHOTO_UPLOAD_URL = "..." sətrinə yapışdırın.
 *
 *  E) GECƏNİN YEKUNU
 *  12. Aşağıda SUMMARY_AT-a yekun mesajının vaxtını yazın (Bakı vaxtı ilə).
 *  13. "planSummary" seçin → ▶ Run → icazə verin. Həmin vaxtda bot qrupa yekunu özü göndərəcək.
 *      "previewSummary" — mesajın necə görünəcəyini log-da göstərir (qrupa göndərmir).
 *      "sendSummary"    — yekunu dərhal qrupa göndərir.
 *  14. Sınaqdan sonra, tədbirdən əvvəl "resetStats" işlədin ki, sınaq şəkilləri sayılmasın.
 *
 *  F) QƏBUL VAXTI VƏ SPAMDAN QORUNMA
 *  15. OPEN_FROM / OPEN_UNTIL — fayllar yalnız bu vaxt aralığında qəbul olunur.
 *      Sınaq zamanı OPEN_FROM boş qalsın; sınaqları bitirəndən sonra tədbir gününü yazın.
 *  16. DEVICE_LIMIT — bir telefondan 10 dəqiqədə ən çox neçə fayl; GLOBAL_LIMIT — hamıdan bir saatda.
 *      Limitə düşən qonağın faylları itmir: sayt onları saxlayıb bir az sonra özü göndərir.
 *
 * Kodu sonradan dəyişsəniz: Deploy → Manage deployments → ✎ → Version: "New version" → Deploy
 * (URL eyni qalır).
 */

const BOT_TOKEN = "BURAYA_BOT_TOKENİNİ_YAZIN";
const CHAT_ID = "BURAYA_QRUPUN_ID-SİNİ_YAZIN";

// false: şəkil Telegram-da adi foto kimi görünür (rahat baxılır, Telegram bir az sıxır).
// true:  fayl kimi göndərilir (orijinal keyfiyyət, amma söhbətdə önizləmə kiçik olur).
const SEND_AS_FILE = false;

const TIMEZONE = "Asia/Baku";
const MAX_PHOTO_BYTES = 20 * 1024 * 1024;   // bir şəkil üçün maksimum 20 MB
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;   // bir video üçün maksimum 25 MB (saytda da 25)
const PHOTO_LIMIT = 10 * 1024 * 1024;       // Telegram "photo" üçün 10 MB qəbul edir, böyüyü fayl kimi gedir

/// Gecənin yekunu: bot bu vaxtda qrupa statistikanı göndərir (il-ay-gün saat:dəqiqə, Bakı vaxtı)
const SUMMARY_AT = "2026-12-21 00:30";
const COUPLE = "Ayxan & Aytac";

// Qəbul vaxtı (Bakı vaxtı). Boş qoysanız — məhdudiyyət yoxdur.
// Sınaqları bitirəndən sonra OPEN_FROM-u tədbir gününə qoyun, məs. "2026-12-20 12:00".
const OPEN_FROM = "";
const OPEN_UNTIL = "2026-12-23 23:59";

// Spamdan qorunma
const DEVICE_LIMIT = 80;     // bir telefondan 10 dəqiqədə ən çox bu qədər fayl
const GLOBAL_LIMIT = 1500;   // bütün qonaqlardan bir saatda ən çox bu qədər fayl
const MAX_FILES = 10;        // bir sorğuda (bir albomda) ən çox 10 fayl — Telegram-ın limiti

// Qaydanı pozan sorğu: təkrar cəhdin mənası yoxdur
function reject(msg) { return Object.assign(new Error(msg), { retry: false }); }
// Müvəqqəti problem: sayt faylı saxlayır və sonra yenidən göndərir
function later(msg, retryAfter) { return Object.assign(new Error(msg), { retry: true, retryAfter: retryAfter || 0 }); }

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    checkOpen();

    const who = String(body.name || "")
      .replace(/[\u0000-\u001f<>]/g, "")
      .trim()
      .slice(0, 60);
    if (!who) throw reject("Ad yazılmayıb");
    // arzu: istəyə görədir; Telegram şəkil altı yazını 1024 simvolla məhdudlaşdırır
    const wish = String(body.wish || "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 850);

    // köhnə sayt versiyası tək fayl göndərirdi: { mime, data }
    const files = Array.isArray(body.files) ? body.files : body.data ? [{ mime: body.mime, data: body.data }] : [];
    if (files.length > MAX_FILES) throw reject("Bir dəfəyə ən çox 10 fayl");

    checkRate(String(body.device || ""), Math.max(1, files.length));

    // yalnız arzu (fayl yoxdur) — adi mesaj kimi
    if (!files.length) {
      if (!wish) throw reject("Boş mesaj");
      tg("sendMessage", { text: `💌 ${who}:\n\n${wish}` });
      record(who, 0, 0, true);
      return json({ ok: true });
    }

    const now = new Date();
    const stamp = Utilities.formatDate(now, TIMEZONE, "yyyy-MM-dd_HH-mm-ss");
    const list = files.map((f, i) => {
      const mime = String(f.mime || "").split(";")[0].toLowerCase();
      const isPhoto = /^image\/(jpeg|png|webp|heic|heif)$/.test(mime);
      const isVideo = /^video\/(mp4|quicktime|webm|3gpp|x-m4v)$/.test(mime);
      if (!isPhoto && !isVideo) throw reject("Yalnız şəkil və video qəbul olunur");
      const bytes = Utilities.base64Decode(String(f.data || ""));
      if (!bytes.length) throw reject("Boş fayl");
      if (bytes.length > (isVideo ? MAX_VIDEO_BYTES : MAX_PHOTO_BYTES)) throw reject("Fayl çox böyükdür");
      const ext = { jpeg: "jpg", quicktime: "mov", "x-m4v": "m4v", "3gpp": "3gp" }[mime.split("/")[1]] || mime.split("/")[1];
      // Telegram-da necə görünəcək: foto, video (yalnız MP4 birbaşa oynayır) və ya fayl
      let type = "document";
      if (isPhoto && !SEND_AS_FILE && bytes.length <= PHOTO_LIMIT && !/heic|heif/.test(mime)) type = "photo";
      if (mime === "video/mp4" || mime === "video/x-m4v") type = "video";
      return { type, isVideo, blob: Utilities.newBlob(bytes, mime, `${stamp}_${who}_${i + 1}.${ext}`) };
    });

    const nVideo = list.filter(x => x.isVideo).length, nPhoto = list.length - nVideo;
    const what = [nPhoto > 1 && `${nPhoto} şəkil`, nVideo > 1 && `${nVideo} video`].filter(Boolean).join(", ");
    let caption = `${nPhoto ? "📸" : "🎬"} ${who} · ${Utilities.formatDate(now, TIMEZONE, "HH:mm")}${what ? " · " + what : ""}`;
    if (wish) caption += `\n\n💌 ${wish}`;

    // Telegram foto+videonu bir albomda qarışdıra bilir, faylları (sənədləri) isə ayrıca albomda
    const media = list.filter(x => x.type !== "document");
    const docs = list.filter(x => x.type === "document");
    if (media.length) { sendAlbum(media, caption); caption = ""; }
    if (docs.length) sendAlbum(docs, caption);

    record(who, nPhoto, nVideo, !!wish);
    return json({ ok: true });
  } catch (err) {
    return json({
      ok: false,
      error: String((err && err.message) || err),
      // Telegram/Google xətalarında (qaydanı pozmayanlarda) sayt yenidən cəhd etsin
      retry: err && err.retry !== undefined ? !!err.retry : true,
      retryAfter: (err && err.retryAfter) || 0,
    });
  }
}

// 1 fayl — adi mesaj; 2–10 fayl — Telegram albomu (bir mesaj)
function sendAlbum(list, caption) {
  if (list.length === 1) {
    const x = list[0];
    const method = { photo: "sendPhoto", video: "sendVideo", document: "sendDocument" }[x.type];
    const payload = { caption };
    payload[x.type] = x.blob;
    if (x.type === "video") payload.supports_streaming = "true";
    tg(method, payload);
    return;
  }
  const payload = {};
  const media = list.map((x, i) => {
    payload["f" + i] = x.blob;
    const m = { type: x.type, media: "attach://f" + i };
    if (i === 0 && caption) m.caption = caption;
    if (x.type === "video") m.supports_streaming = true;
    return m;
  });
  payload.media = JSON.stringify(media);
  tg("sendMediaGroup", payload);
}

// Qəbul vaxtı xaricində fayl qəbul olunmur
function checkOpen() {
  const now = Date.now();
  if (OPEN_FROM && now < Utilities.parseDate(OPEN_FROM, TIMEZONE, "yyyy-MM-dd HH:mm").getTime())
    throw reject("Şəkil qəbulu hələ açılmayıb — tədbir günü yenidən cəhd edin");
  if (OPEN_UNTIL && now > Utilities.parseDate(OPEN_UNTIL, TIMEZONE, "yyyy-MM-dd HH:mm").getTime())
    throw reject("Şəkil qəbulu artıq bağlanıb. Təşəkkür edirik ♡");
}

// Bir telefondan və ümumilikdə gələn faylların sayını məhdudlaşdırır
function checkRate(device, n) {
  const cache = CacheService.getScriptCache();
  const now = Date.now();
  const dev = device.replace(/[^a-z0-9]/gi, "").slice(0, 40) || "anon";
  const devWin = Math.floor(now / 600000), allWin = Math.floor(now / 3600000);
  const devKey = `rl_${dev}_${devWin}`, allKey = `rl_all_${allWin}`;

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = Number(cache.get(devKey) || 0), a = Number(cache.get(allKey) || 0);
    if (d + n > DEVICE_LIMIT) throw later("Çox fayl göndərildi — bir az sonra davam edəcək", Math.ceil(((devWin + 1) * 600000 - now) / 1000));
    if (a + n > GLOBAL_LIMIT) throw later("Hazırda çox fayl gəlir — bir az sonra davam edəcək", Math.ceil(((allWin + 1) * 3600000 - now) / 1000));
    cache.put(devKey, String(d + n), 660);
    cache.put(allKey, String(a + n), 3660);
  } finally {
    lock.releaseLock();
  }
}

// Brauzerdə URL-i açanda işlədiyini göstərir
function doGet() {
  return json({ ok: true, message: "Telegram şəkil göndəricisi işləyir" });
}

// Telegram API çağırışı. Qrupa dəqiqədə ~20 mesajdan çox göndərmək olmur —
// limitə düşsək, Telegram-ın dediyi qədər gözləyib yenidən cəhd edirik.
function tg(method, payload) {
  let chatId = CHAT_ID;
  for (let attempt = 0; attempt < 5; attempt++) {
    let res;
    try {
      res = UrlFetchApp.fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
        method: "post",
        payload: Object.assign({ chat_id: chatId }, payload),
        muteHttpExceptions: true,
      });
    } catch (e) {
      throw later("Telegram-a qoşulmaq alınmadı");
    }
    let out;
    try { out = JSON.parse(res.getContentText()); } catch (e) { throw later("Telegram cavab vermədi"); }
    if (out.ok) return out;

    const p = out.parameters || {};
    if (out.error_code === 429) {
      if ((p.retry_after || 0) <= 30) { Utilities.sleep((p.retry_after || 3) * 1000 + 300); continue; }
      throw later("Telegram hazırda məşğuldur", p.retry_after);
    }
    if (p.migrate_to_chat_id) {
      // qrup "supergroup"-a çevrilibsə, ID dəyişir — yenisi ilə təkrar edirik
      console.warn(`Qrupun ID-si dəyişib. CHAT_ID-ni "${p.migrate_to_chat_id}" ilə əvəz edin.`);
      chatId = String(p.migrate_to_chat_id);
      continue;
    }
    if (out.error_code >= 500) throw later("Telegram-da müvəqqəti xəta");
    throw reject(out.description || "Telegram xətası");
  }
  throw later("Telegram hazırda məşğuldur, bir az sonra yenidən cəhd edin");
}

/* ---------- Statistika (gecənin yekunu üçün) ---------- */

const STATS_KEY = "stats";
function emptyStats() { return { photos: 0, videos: 0, wishes: 0, people: {} }; }
function readStats() {
  const raw = PropertiesService.getScriptProperties().getProperty(STATS_KEY);
  if (!raw) return emptyStats();
  try { return Object.assign(emptyStats(), JSON.parse(raw)); } catch (e) { return emptyStats(); }
}

// Hər uğurlu göndərişdən sonra sayları artırır. Statistika xətası göndərişi pozmamalıdır.
function record(who, photos, videos, hasWish) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const s = readStats();
    s.photos += photos;
    s.videos += videos;
    if (hasWish) s.wishes++;
    // eyni adı fərqli hərflə yazanları bir nəfər sayırıq
    const key = who.toLowerCase().replace(/\s+/g, " ");
    const p = s.people[key] || (s.people[key] = { n: who, c: 0 });
    p.c += photos + videos;
    let data = JSON.stringify(s);
    // Google bir dəyər üçün ~9 KB saxlayır — çox ad olsa, ən az paylaşanları qısaldırıq
    while (data.length > 8500) {
      const keys = Object.keys(s.people).sort((a, b) => s.people[a].c - s.people[b].c);
      s.people["~"] = s.people["~"] || { n: "", c: 0, extra: 0 };
      const drop = keys.find(k => k !== "~");
      if (!drop) break;
      s.people["~"].c += s.people[drop].c;
      s.people["~"].extra++;
      delete s.people[drop];
      data = JSON.stringify(s);
    }
    PropertiesService.getScriptProperties().setProperty(STATS_KEY, data);
  } catch (e) {
    console.warn("Statistika yazılmadı: " + e);
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function summaryText() {
  const s = readStats();
  const people = Object.keys(s.people).filter(k => k !== "~").map(k => s.people[k]);
  const guests = people.length + ((s.people["~"] && s.people["~"].extra) || 0);
  if (!guests) return null;

  const lines = [
    "🌙 Gecənin yekunu",
    "",
    `Təbrik edirik, ${COUPLE}! Bu gecə ${guests} qonaq sizinlə xatirə paylaşdı:`,
    "",
  ];
  if (s.photos) lines.push(`📸 ${s.photos} şəkil`);
  if (s.videos) lines.push(`🎬 ${s.videos} video`);
  if (s.wishes) lines.push(`💌 ${s.wishes} arzu`);

  const top = people.filter(p => p.c >= 3).sort((a, b) => b.c - a.c).slice(0, 3);
  if (top.length) {
    const medals = ["🥇", "🥈", "🥉"];
    lines.push("", "Ən çox paylaşanlar:");
    top.forEach((p, i) => lines.push(`${medals[i]} ${p.n} — ${p.c}`));
  }
  lines.push("", "Xoşbəxt olun! ♡");
  return lines.join("\n");
}

/* ---------- Quraşdırma köməkçiləri (redaktorda ▶ Run ilə işlədin) ---------- */

// Yekun mesajını SUMMARY_AT vaxtına planlaşdırır (yenidən işlətsəniz, köhnə plan silinir)
function planSummary() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === "sendSummary")
    .forEach(t => ScriptApp.deleteTrigger(t));
  const at = Utilities.parseDate(SUMMARY_AT, TIMEZONE, "yyyy-MM-dd HH:mm");
  if (at.getTime() <= Date.now()) { console.log("SUMMARY_AT keçmişdədir — gələcək bir vaxt yazın."); return; }
  ScriptApp.newTrigger("sendSummary").timeBased().at(at).create();
  console.log(`Hazırdır: yekun ${Utilities.formatDate(at, TIMEZONE, "dd.MM.yyyy HH:mm")}-da (Bakı vaxtı) qrupa göndəriləcək.`);
}

// Yekunu qrupa göndərir (plan vaxtı gələndə avtomatik işləyir)
function sendSummary() {
  const text = summaryText();
  if (!text) { console.log("Hələ heç kim heç nə göndərməyib — yekun göndərilmədi."); return; }
  tg("sendMessage", { text });
  console.log("Yekun göndərildi.");
}

// Yekunun necə görünəcəyini yalnız log-da göstərir
function previewSummary() {
  console.log(summaryText() || "Hələ heç kim heç nə göndərməyib.");
}

// Sayları sıfırlayır — sınaqdan sonra, tədbirdən əvvəl işlədin
function resetStats() {
  PropertiesService.getScriptProperties().deleteProperty(STATS_KEY);
  console.log("Statistika sıfırlandı.");
}

// Botun olduğu qrupların ID-lərini göstərir
function findChatId() {
  const res = UrlFetchApp.fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getUpdates`, { muteHttpExceptions: true });
  const out = JSON.parse(res.getContentText());
  if (!out.ok) { console.log("Xəta: " + out.description + " — BOT_TOKEN düzgündür?"); return; }
  const chats = {};
  out.result.forEach(u => {
    const m = u.message || u.edited_message || u.channel_post || u.my_chat_member;
    if (m && m.chat) chats[m.chat.id] = `${m.chat.title || m.chat.first_name || ""} (${m.chat.type})`;
  });
  const ids = Object.keys(chats);
  if (!ids.length) { console.log("Heç bir qrup tapılmadı. Botu qrupa əlavə edin, qrupda bir mesaj yazın və yenidən işlədin."); return; }
  ids.forEach(id => console.log(`CHAT_ID: ${id}   →   ${chats[id]}`));
}

// Qrupa sınaq mesajı göndərir
function testMessage() {
  tg("sendMessage", { text: "✅ Nişan saytı qoşuldu! Qonaqların çəkdiyi şəkillər bura düşəcək." });
  console.log("Göndərildi — Telegram qrupunu yoxlayın.");
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
