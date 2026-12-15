// Tokens of the 6 reviews of the added review round of D4 in zx (m1-review-d4zx-2), from their transcripts, as
// results/m1-review-d4/tokens-recount.cjs: each assistant message once by its id, the four
// numbers of its usage; also the read amount (rule 6: the input of the last call minus that of
// the first; input = input + cache creation + cache read of the call) and the calls.
//   node tokens-recount.cjs > tokens-recount.tsv   (run in this folder)
// With "m1-review-d4 DIR" as arguments, it reads that folder's review/ (D4 round, M1) the same way.
const fs=require("fs");
const dir=process.argv[2]||"review";
console.log(["app","version","responses","output","input","cache_creation","cache_read","sum","first_in","last_in","read"].join("\t"));
const map=Object.fromEntries(fs.readFileSync(`${dir}/names.tsv`,"utf8").trim().split("\n").map(l=>l.split("\t")));
for(const app of Object.keys(map).sort()){
  const f=`${dir}/${app}.transcript.jsonl`;
  const seen=new Set(); let o=0,i=0,cc=0,cr=0; const ins=[];
  for(const l of fs.readFileSync(f,"utf8").split("\n")){if(!l)continue;let j;try{j=JSON.parse(l)}catch{continue}
    const m=j.message; if(j.type!=="assistant"||!m||!m.usage||seen.has(m.id))continue; seen.add(m.id);
    const u=m.usage;o+=u.output_tokens;i+=u.input_tokens;cc+=u.cache_creation_input_tokens||0;cr+=u.cache_read_input_tokens||0;
    ins.push(u.input_tokens+(u.cache_creation_input_tokens||0)+(u.cache_read_input_tokens||0));}
  console.log([app,map[app],seen.size,o,i,cc,cr,o+i+cc+cr,ins[0],ins.at(-1),ins.at(-1)-ins[0]].join("\t"));
}
