import json, sys
# Prints the message of the SubagentHandback call of a transcript.
for l in open(sys.argv[1]):
    d = json.loads(l)
    if d.get("type") != "assistant": continue
    for b in d["message"].get("content") or []:
        if b.get("type") == "tool_use" and b["name"] == "SubagentHandback":
            print(b["input"]["message"])
