# Writes NAME.result.md: python3 result.py NAME TOKENS TOOL_USES MS
import json, sys
n, tok, tu, ms = sys.argv[1:5]
rep = ""
for l in open(n + ".transcript.jsonl"):
    d = json.loads(l)
    if d.get("type") != "assistant": continue
    for b in d["message"]["content"]:
        if b["type"] == "tool_use" and b["name"] == "SubagentHandback": rep = b["input"]["message"]
        elif b["type"] == "text" and not rep: last = b["text"]
open(n + ".result.md", "w").write(f"# {n}\n\nFrom the task notification of the Agent tool: total_tokens (subagent_tokens) {tok}, tool_uses {tu}, duration_ms {ms}.\n\n## The subagent's final report\n\n{rep or last}\n")
