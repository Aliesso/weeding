/**
 * Nişan saytı → Telegram şəkil göndəricisi
 * ------------------------------------------------------------
 * Qonaqların çəkdiyi şəkillər bəy və gəlinin Telegram qrupuna düşür.
 * Bot tokeni burada — Google-un serverində qalır, saytın kodunda görünmür.
 * Drive istifadə olunmur, heç nə saxlanmır: şəkil sadəcə Telegram-a ötürülür.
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
 *   5. Qrupda istənilən bir mesaj yazın (məs. "salam").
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
 * Kodu sonradan dəyişsəniz: Deploy → Manage deployments → ✎ → Version: "New version" → Deploy
 * (URL eyni qalır).
 */

const BOT_TOKEN = "BURAYA_BOT_TOKENİNİ_YAZIN";
const CHAT_ID = "BURAYA_QRUPUN_ID-SİNİ_YAZIN";

// false: şəkil Telegram-da adi foto kimi görünür (rahat baxılır, Telegram bir az sıxır).
// true:  fayl kimi göndərilir (orijinal keyfiyyət, amma söhbətdə önizləmə kiçik olur).
const SEND_AS_FILE = false;

const TIMEZONE = "Asia/Baku";
const MAX_BYTES = 20 * 1024 * 1024;       // bir şəkil üçün maksimum 20 MB
const PHOTO_LIMIT = 10 * 1024 * 1024;     // Telegram "photo" üçün 10 MB qəbul edir, böyüyü fayl kimi gedir

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const who = String(body.name || "")
      .replace(/[\u0000-\u001f<>]/g, "")
      .trim()
      .slice(0, 60);
    if (!who) throw new Error("Ad yazılmayıb");
    // arzu: istəyə görədir; Telegram şəkil altı yazını 1024 simvolla məhdudlaşdırır
    const wish = String(body.wish || "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 850);

    // yalnız arzu (şəkilsiz) — adi mesaj kimi
    if (!body.data) {
      if (!wish) throw new Error("Boş mesaj");
      tg("sendMessage", { text: `💌 ${who}:\n\n${wish}` });
      return json({ ok: true });
    }

    const mime = String(body.mime || "");
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(mime)) throw new Error("Yalnız şəkil qəbul olunur");

    const bytes = Utilities.base64Decode(String(body.data || ""));
    if (!bytes.length) throw new Error("Boş fayl");
    if (bytes.length > MAX_BYTES) throw new Error("Şəkil çox böyükdür");

    const now = new Date();
    const ext = mime.split("/")[1].replace("jpeg", "jpg");
    const fileName = `${Utilities.formatDate(now, TIMEZONE, "yyyy-MM-dd_HH-mm-ss")}_${who}.${ext}`;
    const blob = Utilities.newBlob(bytes, mime, fileName);

    // HEIC-i Telegram foto kimi göstərə bilmir — onu da fayl kimi göndəririk
    const asFile = SEND_AS_FILE || bytes.length > PHOTO_LIMIT || /heic|heif/.test(mime);
    let caption = `📸 ${who} · ${Utilities.formatDate(now, TIMEZONE, "HH:mm")}`;
    if (wish) caption += `\n\n💌 ${wish}`;
    const payload = { caption };
    payload[asFile ? "document" : "photo"] = blob;
    tg(asFile ? "sendDocument" : "sendPhoto", payload);

    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String((err && err.message) || err) });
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
    const res = UrlFetchApp.fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
      method: "post",
      payload: Object.assign({ chat_id: chatId }, payload),
      muteHttpExceptions: true,
    });
    const out = JSON.parse(res.getContentText());
    if (out.ok) return out;

    const p = out.parameters || {};
    if (out.error_code === 429 && (p.retry_after || 0) <= 45) {
      Utilities.sleep((p.retry_after || 3) * 1000 + 300);
      continue;
    }
    if (p.migrate_to_chat_id) {
      // qrup "supergroup"-a çevrilibsə, ID dəyişir — yenisi ilə təkrar edirik
      console.warn(`Qrupun ID-si dəyişib. CHAT_ID-ni "${p.migrate_to_chat_id}" ilə əvəz edin.`);
      chatId = String(p.migrate_to_chat_id);
      continue;
    }
    throw new Error(out.description || "Telegram xətası");
  }
  throw new Error("Telegram hazırda məşğuldur, bir az sonra yenidən cəhd edin");
}

/* ---------- Quraşdırma köməkçiləri (redaktorda ▶ Run ilə işlədin) ---------- */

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
