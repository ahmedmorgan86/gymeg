import re
s = open('app/commercial-panel.tsx', encoding='utf-8').read()
print('--- avatar refs in commercial-panel ---')
for m in re.finditer('avatar', s):
    print(m.start(), s[max(0, m.start() - 160):m.start() + 200].replace('\n', ' '))
    print()
t = open('app/lib/commercial.ts', encoding='utf-8').read()
print('--- photo refs in commercial.ts ---')
for m in re.finditer('photo|picture|image', t):
    print(m.start(), t[max(0, m.start() - 200):m.start() + 260].replace('\n', ' '))
    print()
