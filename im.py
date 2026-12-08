import re
def show(path, keys, width=260):
    s = open(path, encoding='utf-8').read()
    print('#####', path, len(s))
    for key in keys:
        for m in list(re.finditer(re.escape(key), s))[:2]:
            print('  --', key, m.start(), s[max(0, m.start() - width):m.start() + width].replace('\n', ' '))
            print()

show('app/commercial-panel.tsx', ['commercial-club-card', 'logo'])
show('app/club-hub.tsx', ['logo', 'club-avatar'])
show('app/member-avatar.tsx', ['img', 'photo'])
