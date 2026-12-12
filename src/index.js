const {
  Client, GatewayIntentBits, Partials, REST, Routes, SlashCommandBuilder,
  PermissionFlagsBits, EmbedBuilder, AttachmentBuilder
} = require("discord.js");
const express = require("express");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const TOKEN = process.env.BOT_TOKEN;
if (!TOKEN) throw new Error("BOT_TOKEN environment variable is required");

const PORT = Number(process.env.PORT || 3000);
const PREFIX = "!";
const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");
fs.mkdirSync(DATA_DIR, { recursive: true });
let store = { guilds: {}, pending: {}, games: {} };
try { if (fs.existsSync(DATA_FILE)) store = { ...store, ...JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) }; } catch (e) { console.error("Could not load store:", e); }
function save() { fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2)); }
const now = () => Date.now();
const rand = n => crypto.randomInt(0, n);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
function userGame(guildId, userId) {
  store.games[guildId] ||= {};
  store.games[guildId][userId] ||= { coins: 100, xp: 0, level: 1, inventory: [] };
  return store.games[guildId][userId];
}

const gameNames = [
  "coinflip","dice","rps","slots","guess","daily","balance","work","rob","beg",
  "blackjack","duel","quiz","riddle","trivia","roulette","lottery","fish","mine","hunt","leaderboard"
];
const adminNames = [
  "ban","unban","kick","timeout","untimeout","warn","warnings","clear","purge","slowmode",
  "lock","unlock","nickname","role-add","role-remove","announce","poll","serverinfo","userinfo",
  "verify-setup","verify","verify-disable","setprefix","config","say"
];
const descriptions = {
 coinflip:"コインを投げる",dice:"サイコロを振る",rps:"じゃんけん",slots:"スロット",guess:"数字当て",
 daily:"デイリー報酬",balance:"所持コイン",work:"仕事をする",rob:"コインを盗む",beg:"コインをねだる",
 blackjack:"ブラックジャック",duel:"対戦を申し込む",quiz:"クイズ",riddle:"なぞなぞ",trivia:"豆知識クイズ",
 roulette:"ルーレット",lottery:"宝くじ",fish:"釣り",mine:"採掘",hunt:"狩り",leaderboard:"ランキング",
 ban:"メンバーをBAN",unban:"BANを解除",kick:"メンバーをKick",timeout:"タイムアウト",untimeout:"タイムアウト解除",
 warn:"警告",warnings:"警告一覧",clear:"メッセージ削除",purge:"メッセージ一括削除",slowmode:"低速モード",
 lock:"チャンネルをロック",unlock:"ロック解除",nickname:"ニックネーム変更","role-add":"ロール付与","role-remove":"ロール剥奪",
 announce:"告知",poll:"投票",serverinfo:"サーバー情報",userinfo:"ユーザー情報","verify-setup":"認証ロール設定",
 verify:"認証リンク発行","verify-disable":"認証機能停止",setprefix:"Prefix設定",config:"設定表示",say:"Botとして発言"
};
const gameOptions = {
 coinflip:[],dice:[],rps:[],slots:[],guess:[],daily:[],balance:[],work:[],rob:[],beg:[],
 blackjack:[],duel:[{name:"相手",description:"対戦相手",type:6,required:true}],
 quiz:[],riddle:[],trivia:[],roulette:[],lottery:[],fish:[],mine:[],hunt:[],leaderboard:[]
};
const adminOptions = {
 ban:[{name:"user",description:"対象ユーザー",type:6,required:true},{name:"reason",description:"理由",type:3}],
 unban:[{name:"userid",description:"ユーザーID",type:3,required:true}],
 kick:[{name:"user",description:"対象ユーザー",type:6,required:true},{name:"reason",description:"理由",type:3}],
 timeout:[{name:"user",description:"対象ユーザー",type:6,required:true},{name:"minutes",description:"分数",type:4,required:true},{name:"reason",description:"理由",type:3}],
 untimeout:[{name:"user",description:"対象ユーザー",type:6,required:true}],
 warn:[{name:"user",description:"対象ユーザー",type:6,required:true},{name:"reason",description:"理由",type:3}],
 warnings:[{name:"user",description:"対象ユーザー",type:6,required:true}],
 clear:[{name:"count",description:"削除数 (1-100)",type:4,required:true}],
 purge:[{name:"count",description:"削除数 (1-100)",type:4,required:true}],
 slowmode:[{name:"seconds",description:"秒数 (0-21600)",type:4,required:true}],
 lock:[],unlock:[],
 nickname:[{name:"user",description:"対象ユーザー",type:6,required:true},{name:"name",description:"新しい名前",type:3,required:true}],
 "role-add":[{name:"user",description:"対象ユーザー",type:6,required:true},{name:"role",description:"ロール",type:8,required:true}],
 "role-remove":[{name:"user",description:"対象ユーザー",type:6,required:true},{name:"role",description:"ロール",type:8,required:true}],
 announce:[{name:"message",description:"告知内容",type:3,required:true}],
 poll:[{name:"question",description:"投票内容",type:3,required:true}],
 serverinfo:[],userinfo:[{name:"user",description:"対象ユーザー",type:6}],
 "verify-setup":[{name:"role",description:"認証完了時に付与するロール",type:8,required:true}],
 verify:[], "verify-disable":[],
 setprefix:[{name:"prefix",description:"新しいPrefix",type:3,required:true}],
 config:[],say:[{name:"message",description:"発言内容",type:3,required:true}]
};
function makeCommands() {
  const all = [];
  for (const n of gameNames) {
    const b = new SlashCommandBuilder().setName(n).setDescription(descriptions[n]);
    if (n === "duel") b.addUserOption(o => o.setName("opponent").setDescription("対戦相手").setRequired(true));
    all.push(b.toJSON());
  }
  for (const n of adminNames) {
    const b = new SlashCommandBuilder().setName(n).setDescription(descriptions[n]);
    const opts = adminOptions[n] || [];
    for (const x of opts) {
      const add = x.type===6 ? "addUserOption" : x.type===8 ? "addRoleOption" : x.type===4 ? "addIntegerOption" : "addStringOption";
      b[add](o => { o.setName(x.name).setDescription(x.description).setRequired(!!x.required); return o; });
    }
    all.push(b.toJSON());
  }
  all.push(new SlashCommandBuilder().setName("help").setDescription("コマンド一覧").toJSON());
  return all;
}
const client = new Client({ intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers,GatewayIntentBits.GuildMessages,GatewayIntentBits.MessageContent], partials:[Partials.Channel] });

function issueCode(member) {
  const code = crypto.randomBytes(24).toString("hex");
  store.pending[code] = { userId:member.id, guildId:member.guild.id, expires:now()+15*60*1000 };
  save();
  return code;
}
client.on("guildMemberAdd", async member => {
  const cfg = store.guilds[member.guild.id];
  if (!cfg?.verifyRole || cfg.disabled) return;
  try {
    const code = issueCode(member);
    const base = process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`;
    await member.send(`サーバー参加ありがとうございます！次のページで画像認証を完了してください。\n${base}/verify?code=${code}\nこのリンクは15分で失効します。`);
  } catch { console.log(`Could not DM verification link to ${member.user.tag}`); }
});

const app = express();
app.disable("x-powered-by");
app.use(express.urlencoded({extended:false}));
app.use(express.json({limit:"20kb"}));
const challenges = new Map();
function page(title, body) {
 return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><link href="https://fonts.googleapis.com/css2?family=Orbitron:wght@500;700;900&family=Noto+Sans+JP:wght@400;700&display=swap" rel="stylesheet"><style>
 *{box-sizing:border-box}body{margin:0;min-height:100vh;color:#eef2ff;font-family:'Noto Sans JP',sans-serif;background:radial-gradient(ellipse at 20% 15%,#30206b 0,transparent 42%),radial-gradient(ellipse at 90% 85%,#063b61 0,transparent 40%),#080b18;display:grid;place-items:center;padding:24px}.card{width:min(100%,510px);padding:34px;border:1px solid #6c5ce755;border-radius:24px;background:#11182beF;box-shadow:0 0 55px #5b3df633, inset 0 0 30px #3b82f610}.logo{font:900 13px Orbitron;letter-spacing:4px;color:#a78bfa}.orb{height:5px;border-radius:9px;background:linear-gradient(90deg,#7c3aed,#22d3ee);margin:18px 0 28px}h1{font:700 25px Orbitron;margin:0 0 12px}p{color:#b9c3dc;line-height:1.8}.captcha{display:block;width:100%;height:100px;background:#080d20;border:1px solid #39466a;border-radius:12px;margin:20px 0}input{width:100%;padding:15px;border-radius:10px;border:1px solid #475579;background:#090f20;color:white;font-size:18px;letter-spacing:5px;outline:none}button{width:100%;padding:15px;margin-top:16px;border:0;border-radius:10px;color:white;font-weight:700;font-size:16px;background:linear-gradient(100deg,#7c3aed,#2563eb);cursor:pointer;box-shadow:0 8px 24px #4f46e544}button:hover{filter:brightness(1.15)}.hint{font-size:12px;color:#8492b5;margin-top:18px}.ok{color:#86efac}.err{color:#fda4af}</style></head><body><main class="card"><div class="logo">NEXUS // SECURITY GATE</div><div class="orb"></div>${body}<div class="hint">SECURE CAPTCHA GATE · DISCORD VERIFICATION</div></main></body></html>`;
}
function svgCaptcha(answer) {
 const chars = answer.split("").map((c,i)=>`<text x="${25+i*34}" y="${65+rand(17)-8}" transform="rotate(${rand(26)-13} ${25+i*34} 55)" fill="hsl(${rand(360)},90%,72%)" font-size="37" font-family="monospace" font-weight="bold">${c}</text>`).join("");
 const lines = Array.from({length:5},()=>`<path d="M${rand(300)} ${rand(100)} Q${rand(150)} ${rand(100)} ${rand(300)} ${rand(100)}" stroke="#${rand(0xffffff).toString(16).padStart(6,"0")}" opacity=".65" fill="none"/>`).join("");
 return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="100%" height="100%" rx="10" fill="#0b1024"/>${lines}${chars}</svg>`;
}
app.get("/",(_req,res)=>res.type("html").send(page("Nexus Bot",`<h1>NEXUS BOT</h1><p>Discord Gaming & Verification System</p><p>認証リンクをDiscordのDMから開いてください。</p>`)));
app.get("/verify",(req,res)=>{
 const code=String(req.query.code||"");
 const pending=store.pending[code];
 if(!pending || pending.expires<now()) return res.status(400).type("html").send(page("Link expired",`<h1>LINK EXPIRED</h1><p class="err">認証リンクが無効、または期限切れです。Discordで /verify を実行して新しいリンクを取得してください。</p>`));
 const answer=Array.from({length:6},()=> "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[rand(32)]).join("");
 const id=crypto.randomBytes(18).toString("hex");
 challenges.set(id,{code,answer,expires:now()+5*60*1000,tries:0});
 const svg=Buffer.from(svgCaptcha(answer)).toString("base64");
 res.type("html").send(page("CAPTCHA Verification",`<h1>HUMAN VERIFICATION</h1><p>画像内の6文字を入力してDiscord認証を完了してください。</p><img class="captcha" alt="CAPTCHA image" src="data:image/svg+xml;base64,${svg}"><form method="post" action="/verify"><input type="hidden" name="challenge" value="${id}"><input type="text" name="answer" placeholder="ENTER CODE" maxlength="6" minlength="6" required autocomplete="off"><button type="submit">VERIFY IDENTITY →</button></form>`));
});
app.post("/verify",async(req,res)=>{
 const id=String(req.body.challenge||""), answer=String(req.body.answer||"").trim().toUpperCase();
 const c=challenges.get(id);
 if(!c || c.expires<now()) return res.status(400).type("html").send(page("Expired",`<h1>SESSION EXPIRED</h1><p class="err">ページを開き直して再試行してください。</p>`));
 c.tries++;
 if(c.tries>5){challenges.delete(id);return res.status(429).type("html").send(page("Blocked",`<h1>TOO MANY ATTEMPTS</h1><p class="err">試行回数の上限です。新しい認証リンクを取得してください。</p>`));}
 if(answer!==c.answer) return res.status(400).type("html").send(page("Try again",`<h1>INCORRECT CODE</h1><p class="err">認証コードが違います。DiscordのDMにあるリンクを再度開いてください。</p><a href="/verify?code=${encodeURIComponent(c.code)}" style="color:#a78bfa">再読み込み</a>`));
 const pending=store.pending[c.code];
 if(!pending || pending.expires<now()) return res.status(400).type("html").send(page("Expired",`<h1>LINK EXPIRED</h1><p class="err">認証リンクが期限切れです。</p>`));
 try {
   const guild=await client.guilds.fetch(pending.guildId);
   const member=await guild.members.fetch(pending.userId);
   const cfg=store.guilds[pending.guildId];
   if(!cfg?.verifyRole || cfg.disabled) throw new Error("Verification is not configured");
   await member.roles.add(cfg.verifyRole,"Completed web CAPTCHA verification");
   delete store.pending[c.code]; challenges.delete(id); save();
   return res.type("html").send(page("Verified",`<h1 class="ok">ACCESS GRANTED</h1><p class="ok">認証が完了しました。Discordに戻ってください。</p>`));
 } catch(e) {
   console.error("Verification role assignment failed:",e);
   return res.status(500).type("html").send(page("Failed",`<h1 class="err">VERIFICATION FAILED</h1><p>ロール付与に失敗しました。サーバー管理者にBot権限とロール位置を確認してもらってください。</p>`));
 }
});
app.get("/health",(_req,res)=>res.json({ok:true,bot:client.isReady()}));
app.listen(PORT,"0.0.0.0",()=>console.log(`Web server listening on ${PORT}`));

async function gameReply(ctx, name, args={}) {
 const gid=ctx.guildId, uid=ctx.user.id, g=userGame(gid,uid);
 const reply=async content=>ctx.reply({content,ephemeral:ctx.isChatInputCommand?.()||false});
 const bet=Math.max(1,Math.min(1000,Number(args.amount)||10));
 const pick=a=>a[rand(a.length)];
 switch(name){
  case "coinflip": {const win=rand(2)===0; if(win)g.coins+=bet;else g.coins-=bet;save();return reply(`${win?"🪙 表！勝ち":"🪙 裏！負け"} ${bet}コイン。残高: ${g.coins}`);}
  case "dice": {const n=rand(6)+1;g.xp+=5;save();return reply(`🎲 ${n} が出ました！ (+5 XP)`);}
  case "rps": {const a=pick(["グー","チョキ","パー"]), b=pick(["グー","チョキ","パー"]);const win=a===b?"あいこ":(a==="グー"&&b==="チョキ"||a==="チョキ"&&b==="パー"||a==="パー"&&b==="グー")?"あなたの勝ち":"Botの勝ち";return reply(`✊ あなた: ${a} / Bot: ${b} → ${win}`);}
  case "slots": {const a=[pick(["🍒","🍋","💎","7️⃣"]),pick(["🍒","🍋","💎","7️⃣"]),pick(["🍒","🍋","💎","7️⃣"])];const win=a.every(x=>x===a[0]);g.coins+=win?bet*4:-bet;save();return reply(`${a.join(" | ")} ${win?`大当たり +${bet*4}`:`残念 -${bet}`} / 残高 ${g.coins}`);}
  case "guess": {const n=rand(10)+1;return reply(`🔢 数字当て！1〜10の数字を予想してね。今回の答えは **${n}** でした（次回は当ててね！）`);}
  case "daily": {g.coins+=100;g.xp+=10;save();return reply(`🎁 デイリー報酬 +100コイン / +10 XP！残高 ${g.coins}`);}
  case "balance":return reply(`💰 ${g.coins} コイン / Lv.${g.level} / ${g.xp} XP`);
  case "work": {const n=rand(81)+20;g.coins+=n;g.xp+=8;save();return reply(`🧰 お仕事完了！ +${n}コイン / +8 XP`);}
  case "rob": {const target=ctx.options?.getUser("target");if(!target)return reply("盗む対象はPrefix版では未対応です。");return reply("盗みは安全のためこのサンプルでは無効です。");}
  case "beg": {const n=rand(31);g.coins+=n;save();return reply(`🥺 通行人から ${n} コインもらいました。`);}
  case "blackjack": {const a=rand(10)+12,b=rand(10)+12;g.coins+=a>b?bet:-bet;save();return reply(`🃏 あなた ${a} / ディーラー ${b} → ${a>b?"勝ち":"負け"} / 残高 ${g.coins}`);}
  case "duel":return reply("⚔️ 対戦チャレンジを送信しました！（簡易版: 相手の応答待ちは未実装）");
  case "quiz":case "trivia": {const q=[["日本の首都は？","東京"],["1+1は？","2"],["地球の衛星は？","月"]][rand(3)];return reply(`🧠 ${q[0]} 答え: ||${q[1]}||`);}
  case "riddle":return reply("🧩 なぞなぞ: パンはパンでも食べられないパンは？ 答え: ||フライパン||");
  case "roulette": {const n=rand(37);g.coins+=n===0?bet*10:-bet;save();return reply(`🎡 ${n}！ ${n===0?`大当たり +${bet*10}`:`- ${bet}コイン`}`);}
  case "lottery": {const win=rand(20)===0;g.coins+=win?500:-20;save();return reply(win?"🎉 宝くじ当選！+500コイン":"🎟️ はずれ。-20コイン");}
  case "fish":case "mine":case "hunt": {const n=rand(51)+10;g.coins+=n;g.xp+=12;save();return reply(`${name==="fish"?"🎣 釣り":name==="mine"?"⛏️ 採掘":"🏹 狩り"}成功！ +${n}コイン / +12 XP`);}
  case "leaderboard": {const top=Object.entries(store.games[gid]||{}).sort((a,b)=>b[1].coins-a[1].coins).slice(0,10);return reply("🏆 コインランキング\n"+(top.map(([id,v],i)=>`${i+1}. <@${id}> — ${v.coins}`).join("\n")||"データなし"));}
 }
}
function isAdmin(member) {
 return member?.permissions?.has(PermissionFlagsBits.Administrator) || member?.permissions?.has(PermissionFlagsBits.ManageGuild);
}
async function adminRun(ctx,name,args={}) {
 const guild=ctx.guild, member=ctx.member;
 const opt=(key)=>ctx.options?.get(key)?.value ?? args[key];
 const user=(key)=>ctx.options?.getUser(key) ?? args.user;
 const reply=async content=>ctx.reply({content,ephemeral:ctx.isChatInputCommand?.()||false});
 if(!guild)return reply("サーバー内で実行してください。");
 const perms={
  ban:PermissionFlagsBits.BanMembers,unban:PermissionFlagsBits.BanMembers,kick:PermissionFlagsBits.KickMembers,
  timeout:PermissionFlagsBits.ModerateMembers,untimeout:PermissionFlagsBits.ModerateMembers,
  warn:PermissionFlagsBits.ModerateMembers,warnings:PermissionFlagsBits.ModerateMembers,
  clear:PermissionFlagsBits.ManageMessages,purge:PermissionFlagsBits.ManageMessages,slowmode:PermissionFlagsBits.ManageChannels,
  lock:PermissionFlagsBits.ManageChannels,unlock:PermissionFlagsBits.ManageChannels,nickname:PermissionFlagsBits.ManageNicknames,
  "role-add":PermissionFlagsBits.ManageRoles,"role-remove":PermissionFlagsBits.ManageRoles,
  announce:PermissionFlagsBits.ManageMessages,poll:PermissionFlagsBits.ManageMessages,
  "verify-setup":PermissionFlagsBits.ManageGuild,"verify-disable":PermissionFlagsBits.ManageGuild,
  setprefix:PermissionFlagsBits.ManageGuild,say:PermissionFlagsBits.ManageMessages
 };
 if(perms[name] && !member.permissions.has(perms[name])) return reply("このコマンドを実行する権限がありません。");
 const target=user("user");
 try {
 switch(name){
  case "ban":await guild.members.ban(target,{reason:opt("reason")||"No reason"});return reply(`🔨 ${target.tag} をBANしました。`);
  case "unban":await guild.members.unban(opt("userid"));return reply("BANを解除しました。");
  case "kick":{const m=await guild.members.fetch(target.id);await m.kick(opt("reason")||"No reason");return reply(`${target.tag} をKickしました。`);}
  case "timeout":{const m=await guild.members.fetch(target.id);const mins=Math.max(1,Math.min(40320,Number(opt("minutes"))));await m.timeout(mins*60000,opt("reason"));return reply(`${target.tag} を${mins}分タイムアウトしました。`);}
  case "untimeout":{const m=await guild.members.fetch(target.id);await m.timeout(null);return reply(`${target.tag} のタイムアウトを解除しました。`);}
  case "warn":{store.guilds[guild.id]||={};store.guilds[guild.id].warnings||={};store.guilds[guild.id].warnings[target.id]||=[];store.guilds[guild.id].warnings[target.id].push({reason:opt("reason")||"No reason",by:ctx.user.id,at:now()});save();return reply(`${target.tag} に警告を記録しました。`);}
  case "warnings":return reply(JSON.stringify(store.guilds[guild.id]?.warnings?.[target.id]||[]));
  case "clear":case "purge":{const n=Math.max(1,Math.min(100,Number(opt("count"))));const msgs=await ctx.channel.bulkDelete(n,true);return reply(`${msgs.size}件削除しました。`);}
  case "slowmode":{const n=Math.max(0,Math.min(21600,Number(opt("seconds"))));await ctx.channel.setRateLimitPerUser(n);return reply(`低速モードを${n}秒に設定しました。`);}
  case "lock":await ctx.channel.permissionOverwrites.edit(guild.roles.everyone,{SendMessages:false});return reply("🔒 チャンネルをロックしました。");
  case "unlock":await ctx.channel.permissionOverwrites.edit(guild.roles.everyone,{SendMessages:null});return reply("🔓 ロックを解除しました。");
  case "nickname":{const m=await guild.members.fetch(target.id);await m.setNickname(opt("name"));return reply("ニックネームを変更しました。");}
  case "role-add":case "role-remove":{const m=await guild.members.fetch(target.id);const role=ctx.options?.getRole("role")||args.role;if(name==="role-add")await m.roles.add(role);else await m.roles.remove(role);return reply("ロールを更新しました。");}
  case "announce":return ctx.channel.send(`📢 **お知らせ**\n${opt("message")}`).then(()=>reply("告知しました。"));
  case "poll":{const m=await ctx.channel.send(`📊 **${opt("question")}**\n👍 = 賛成　👎 = 反対`);await m.react("👍");await m.react("👎");return reply("投票を作成しました。");}
  case "serverinfo":return reply(`**${guild.name}**\nメンバー: ${guild.memberCount}\n作成日: ${guild.createdAt.toLocaleDateString("ja-JP")}`);
  case "userinfo":{const u=target||ctx.user;return reply(`${u.tag} / ID: ${u.id} / 作成日: ${u.createdAt.toLocaleDateString("ja-JP")}`);}
  case "verify-setup":{const role=ctx.options?.getRole("role")||args.role;store.guilds[guild.id]||={};store.guilds[guild.id].verifyRole=role.id;store.guilds[guild.id].disabled=false;save();return reply(`認証完了ロールを ${role.name} に設定しました。`);}
  case "verify":{const m=await guild.members.fetch(ctx.user.id);const code=issueCode(m);const base=process.env.RENDER_EXTERNAL_URL||`http://localhost:${PORT}`;return reply(`認証URL: ${base}/verify?code=${code}`);}
  case "verify-disable":store.guilds[guild.id]||={};store.guilds[guild.id].disabled=true;save();return reply("Web認証を停止しました。");
  case "setprefix":{const p=String(opt("prefix"));if(p.length>3)return reply("Prefixは3文字以内です。");store.guilds[guild.id]||={};store.guilds[guild.id].prefix=p;save();return reply(`Prefixを ${p} に設定しました。`);}
  case "config":return reply(JSON.stringify(store.guilds[guild.id]||{},null,2));
  case "say":return ctx.channel.send(String(opt("message")).slice(0,1800)).then(()=>reply("送信しました。"));
 }
 }catch(e){console.error(`Admin command ${name} failed`,e);return reply(`実行に失敗しました: ${e.message}`);}
}
client.on("interactionCreate",async interaction=>{
 if(!interaction.isChatInputCommand())return;
 const name=interaction.commandName;
 try {
  if(name==="help")return interaction.reply({content:`🎮 **ゲーム21個**\n${gameNames.map(n=>`/${n}`).join(" · ")}\n\n🛡️ **管理25個**\n${adminNames.map(n=>`/${n}`).join(" · ")}\n\nPrefix: \`!\`（例: \`!daily\`）`,ephemeral:true});
  if(gameNames.includes(name))return gameReply(interaction,name);
  if(adminNames.includes(name))return adminRun(interaction,name);
 }catch(e){console.error(e);if(!interaction.replied)interaction.reply({content:"エラーが発生しました。",ephemeral:true}).catch(()=>{});}
});
client.on("messageCreate",async msg=>{
 if(msg.author.bot||!msg.guild)return;
 const prefix=store.guilds[msg.guild.id]?.prefix||PREFIX;
 if(!msg.content.startsWith(prefix))return;
 const [name,...parts]=msg.content.slice(prefix.length).trim().split(/\s+/);
 if(!name)return;
 const args={};
 if(["ban","kick","timeout","untimeout","warn","warnings","nickname","role-add","role-remove","userinfo","duel"].includes(name)) {
  const id=(parts[0]||"").replace(/[<@!>]/g,"");
  if(/^\d{17,20}$/.test(id))args.user=await client.users.fetch(id).catch(()=>null);
 }
 if(name==="ban"||name==="kick"||name==="warn")args.reason=parts.slice(1).join(" ");
 if(name==="timeout"){args.minutes=Number(parts[1]||10);args.reason=parts.slice(2).join(" ");}
 if(name==="unban")args.userid=parts[0];
 if(["clear","purge"].includes(name))args.count=Number(parts[0]||10);
 if(name==="slowmode")args.seconds=Number(parts[0]||0);
 if(name==="nickname"){args.name=parts.slice(1).join(" ");}
 if(name==="role-add"||name==="role-remove"){args.role=msg.mentions.roles.first();}
 if(name==="announce"||name==="poll"||name==="say")args.message=parts.join(" "),args.question=parts.join(" ");
 if(name==="verify-setup")args.role=msg.mentions.roles.first();
 if(name==="setprefix")args.prefix=parts[0];
 const ctx={guild:msg.guild,guildId:msg.guild.id,user:msg.author,member:msg.member,channel:msg.channel,
  options:{get:(k)=>({value:args[k]}),getUser:(k)=>args.user,getRole:(k)=>args.role},
  reply:content=>msg.reply(content)};
 try {
  if(name==="help")return msg.reply(`🎮 ${gameNames.join(", ")}\n🛡️ ${adminNames.join(", ")}`);
  if(gameNames.includes(name))return gameReply(ctx,name,args);
  if(adminNames.includes(name))return adminRun(ctx,name,args);
 }catch(e){console.error(e);msg.reply("コマンド実行中にエラーが発生しました。").catch(()=>{});}
});
(async()=>{
 try {
  await client.login(TOKEN);
  const rest=new REST({version:"10"}).setToken(TOKEN);
  await rest.put(Routes.applicationCommands(client.application.id),{body:makeCommands()});
  console.log(`Logged in as ${client.user.tag}; registered ${gameNames.length} games and ${adminNames.length} admin commands.`);
 }catch(e){console.error("Startup failed:",e);process.exit(1);}
})();
