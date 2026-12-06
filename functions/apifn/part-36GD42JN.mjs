import{a as S,c as i}from"./part-GXBBUWBY.mjs";import{e as u}from"./part-ZAAAO7UE.mjs";var I=u(S(),1);async function $(s,a,n){var t,e;let r=typeof process<"u"&&((t=process.env)===null||t===void 0?void 0:t.SESSION_DOMAIN)||"server",c=typeof process<"u"&&((e=process.env)===null||e===void 0?void 0:e.SESSION_ORIGIN)||"server",p=n??(await i()).appId,d="Sign this message to authenticate with our application.",o=new Date,g=o.toISOString(),m=new Date(o.getTime()+300*1e3).toISOString();return`${d}

Wallet address:
${s}

App ID: ${p}
Domain: ${r}
Origin: ${c}
Nonce: ${a}
Issued At: ${g}
Expiration Time: ${m}`}export{$ as genSolanaMessage};
