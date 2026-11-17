const fs=require("fs");
const lines=fs.readFileSync("D:/wuxianhuabu/canvas-decompiled/13-\u753B\u5E03\u5E94\u7528\u53CD\u7F16\u8BD1/app-deobfuscated.js","utf8").split(/\r?\n/);
const de=(t)=>t.replace(/\\u([0-9a-fA-F]{4})/g,(_,h)=>String.fromCharCode(parseInt(h,16)));
for(let i=41560;i<41612;i++){const t=de(lines[i]).trim(); if(t) console.log("  "+(i+1)+"| "+t.slice(0,144));}
