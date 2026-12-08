import re
def show(path, key, width=340, limit=2):
    s = open(path, encoding='utf-8').read()
    print('#####', path, key)
    for m in list(re.finditer(re.escape(key), s))[:limit]:
        print(s[max(0, m.start() - width):m.start() + width].replace('\n', ' '))
        print()

show('app/workspace.tsx', 'brand-mark', 200, 2)
show('app/member-avatar.tsx', 'if(member.photo', 260, 1)
show('app/report-header.tsx', 'print-brand-logo', 200, 1)
