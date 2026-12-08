import re
s = open('app/globals.css', encoding='utf-8').read()
for m in re.finditer(r'theme-dark', s):
    seg = s[max(0, m.start() - 80):m.start() + 160].replace('\n', ' ')
    print(m.start(), seg)
    print()
g = open('app/gymeg-design.css', encoding='utf-8').read()
print('--- gymeg-design root/body var defs ---')
for m in re.finditer(r'(body|:root|html)\s*\{', g):
    print(m.start(), g[m.start():m.start() + 320].replace('\n', ' '))
    print()
