import re
from difflib import SequenceMatcher


def code_line_changes(original, updated):
    before = re.split(r'\r\n|\r|\n', original)
    after = re.split(r'\r\n|\r|\n', updated)
    start = 0
    old_end, new_end = len(before), len(after)
    while start < min(old_end, new_end) and before[start] == after[start]:
        start += 1
    while old_end > start and new_end > start and before[old_end - 1] == after[new_end - 1]:
        old_end -= 1
        new_end -= 1

    # Limit worst-case work on large, heavily rewritten or generated files.
    if old_end + new_end - 2 * start > 2000:
        return [{'line': start + 1, 'added': new_end - start, 'removed': old_end - start}]

    matcher = SequenceMatcher(None, before[start:old_end], after[start:new_end], autojunk=False)
    return [
        {'line': start + new_start + 1, 'added': new_stop - new_start, 'removed': old_stop - old_start}
        for tag, old_start, old_stop, new_start, new_stop in matcher.get_opcodes() if tag != 'equal'
    ]
