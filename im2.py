import re
def show(path, keys, width=300, limit=2):
    s = open(path, encoding='utf-8').read()
    print('#####', path, len(s))
    for key in keys:
        hits = list(re.finditer(re.escape(key), s))[:limit]
        print('  ==', key, len(list(re.finditer(re.escape(key), s))))
        for m in hits:
            print('   ', s[max(0, m.start() - width):m.start() + width].replace('\n', ' '))
            print()

show('app/club-hub.tsx', ['<main', 'commercial-shell'])
show('app/workspace.tsx', ['currentLogo'], 220, 3)
show('app/account-menu.tsx', ['user-avatar'], 300, 2)
