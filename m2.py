s = open('app/member/member-app.tsx', encoding='utf-8').read()
i = s.find('تسجيل الدخول')
print('LOGIN at', i)
print(s[max(0, i - 2200):i + 2400])
