import json
import re

transcript_path = "/Users/paridhiagarwal/.gemini/antigravity/brain/7b4c48fb-7a7c-4c6a-b404-a212fa3fb292/.system_generated/logs/transcript_full.jsonl"
output_path = "/Users/paridhiagarwal/Documents/PARIDHI_PROJECT/clean_test_cases.csv"

test_cases = []

with open(transcript_path, "r") as f:
    for line in f:
        try:
            data = json.loads(line)
            if data.get("type") == "USER_INPUT":
                content = data.get("content", "")
                if "SNE-TC-" in content:
                    lines = content.split('\n')
                    for l in lines:
                        if "SNE-TC-" in l and "\t" in l:
                            test_cases.append(l.strip())
        except json.JSONDecodeError:
            pass

# Keep original order while deduplicating
seen = set()
ordered_tc = []
for tc in test_cases:
    if tc not in seen:
        seen.add(tc)
        ordered_tc.append(tc)

with open(output_path, "w") as f:
    for tc in ordered_tc:
        f.write(tc + "\n")

print(f"Extracted {len(ordered_tc)} test cases.")
