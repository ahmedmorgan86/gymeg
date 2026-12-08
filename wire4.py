p = 'app/workspace.tsx'
s = open(p, encoding='utf-8').read()

anchor = "import ClubSettings,{type Licence} from './club-settings';"
assert s.count(anchor) == 1
s = s.replace(anchor, anchor + "\nimport BrandImage from './brand-image';")

old1 = '{clubBrand?.logo?<Image src={clubBrand.logo} width={128} height={128} alt="" unoptimized/>:<Image src="/icons/brand-main.svg?v=20261029-gymeg" width={128} height={128} alt=""/>}'
new1 = '<BrandImage src={clubBrand?.logo} label={s?.settings.name} fallback={<Image src="/icons/brand-main.svg?v=20261029-gymeg" width={128} height={128} alt=""/>}/>'
assert s.count(old1) == 1, ('old1', s.count(old1))
s = s.replace(old1, new1)

old2 = '{currentLogo?<Image src={currentLogo} alt="" unoptimized width={256} height={256}/>:<Image src="/icons/brand-main.svg?v=20261029-gymeg" width={256} height={256} alt=""/>}'
new2 = '<BrandImage src={currentLogo} label={s?.settings.name} fallback={<Image src="/icons/brand-main.svg?v=20261029-gymeg" width={256} height={256} alt=""/>}/>'
assert s.count(old2) == 1, ('old2', s.count(old2))
s = s.replace(old2, new2)

open(p, 'w', encoding='utf-8').write(s)
print('workspace brand marks now fail safe')
