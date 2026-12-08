import re
g = open('app/gymeg-design.css', encoding='utf-8').read()
print('len', len(g))
# where are --pt- tokens defined?
for m in list(re.finditer(r'--pt-background\s*:', g))[:8]:
    print(m.start(), g[max(0, m.start() - 260):m.start() + 220].replace('\n', ' '))
    print()
print('--- presetThemeStyle / themes list in ts ---')
t = open('app/lib/themes.ts', encoding='utf-8').read()
print(t[:1500])
