import re
g = open('app/gymeg-design.css', encoding='utf-8').read()
for key in ['account-card', 'account-photo', 'commercial-shell', 'support-shell', 'platform']:
    print('===', key, g.count(key))
    for m in list(re.finditer(re.escape(key), g))[:3]:
        print(m.start(), g[max(0, m.start() - 120):m.start() + 300].replace('\n', ' '))
        print()
