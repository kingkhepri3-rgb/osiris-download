// A pretend mailbox with made-up emails. It lives only on the test computer.
const tls = require("tls"), fs = require("fs"), rl = require("readline");
const mails = { 4: ["Ann Lee <ann@example.org>", "Order for 12 cakes"], 7: ["City Water <bills@example.org>", "Your December bill"], 9: ["Tom <tom@example.org>", "Lunch on Friday?"] };
tls.createServer({ pfx: fs.readFileSync("tools/mail.pfx"), passphrase: "demo" }, (s) => {
  const say = (t) => s.write(t + "\r\n"); s.on("error", () => {}); say("* OK hello");
  rl.createInterface({ input: s }).on("line", (l) => {
    const i = l.indexOf(" "), tag = l.slice(0, i), c = l.slice(i + 1); console.log(c.startsWith("LOGIN") ? "LOGIN" : c);
    if (c.startsWith("SELECT")) say(`* ${Object.keys(mails).length} EXISTS\r\n* OK [UIDVALIDITY 77] ok`);
    if (c.startsWith("UID SEARCH")) say("* SEARCH " + Object.keys(mails).join(" "));
    if (c.startsWith("LIST")) say('* LIST (\\HasNoChildren) "/" "INBOX"\r\n* LIST (\\HasNoChildren \\Trash) "/" "Trash"');
    if (c.startsWith("UID MOVE")) delete mails[c.split(" ")[2]];
    if (c.startsWith("UID FETCH")) c.split(" ")[2].split(",").forEach((u, n) => { if (!mails[u]) return; const h = `From: ${mails[u][0]}\r\nSubject: ${mails[u][1]}\r\nDate: Mon, 21 Dec 2026 10:00:00 +0000\r\n\r\n`; s.write(`* ${n + 1} FETCH (UID ${u} BODY[HEADER.FIELDS (FROM SUBJECT DATE)] {${Buffer.byteLength(h)}}\r\n${h})\r\n`); });
    say(tag + " OK done");
  });
}).listen(993, "127.0.0.1", () => console.log("mailbox ready"));
