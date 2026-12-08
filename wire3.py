import re
p = 'app/workspace.tsx'
s = open(p, encoding='utf-8').read()
original_len = len(s)

# 1. import the new component
anchor = "import TaskPanels from './task-panels';"
assert s.count(anchor) == 1
s = s.replace(anchor, anchor + "\nimport ClubSettings,{type Licence} from './club-settings';")

# 2. SettingsPanel gains the licence prop
old_sig = 'function SettingsPanel({state,tenant,owner,admin,ar,busy,branch,onBranch,onModal,demo,onLanguage,onExport,onUsers,mutate}:{tenant:string;owner:boolean;state:GymState;admin:boolean;ar:boolean;busy:boolean;branch:string;onBranch:(id:string)=>void;onModal:(modal:Modal)=>void;demo:boolean;onLanguage:()=>void;onExport:(kind:"members"|"payments")=>void;onUsers:()=>void;mutate:(operation:Omit<Operation,"branch">&{type:string})=>Promise<boolean>})'
assert s.count(old_sig) == 1
new_sig = old_sig.replace('{state,tenant,owner,admin,', '{state,tenant,license,owner,admin,', 1).replace('{tenant:string;owner:boolean;', '{tenant:string;license:Licence|null;owner:boolean;', 1)
assert 'license:Licence|null' in new_sig and 'state,tenant,license' in new_sig
s = s.replace(old_sig, new_sig)

# 3. drop the old section head (it now lives inside the club page)
start = s.find('{SectionHead({eyebrow:"MAKE IT YOURS"')
assert start > 0
end = s.find('})}', start)
assert end > start
s = s[:start] + s[end + 3:]

# 4. the first tab body is now the club page
panel = s.find('function SettingsPanel')
assert panel > 0
body_start = s.find('<div className="task-content"><section className="card"><div className="card-head"><div><h2>{t("هوية النادي"', panel)
assert body_start > panel
body_end = s.find('<div className="task-content"><section className="card theme-gallery">', body_start)
assert body_end > body_start
club = '<ClubSettings state={s!} tenant={tenant} license={license} owner={owner} admin={admin} ar={ar} busy={busy} branch={branch} onBranch={onBranch} onModal={onModal} onUsers={onUsers} onLanguage={onLanguage} mutate={mutate}/>\n'
s = s[:body_start] + club + s[body_end:]

# 5. pass the licence in from the packet
call_old = '<SettingsPanel state={s!} tenant={packet.owner} owner={packet.role==="owner"}'
assert s.count(call_old) == 1
s = s.replace(call_old, '<SettingsPanel state={s!} tenant={packet.owner} license={packet.license??null} owner={packet.role==="owner"}')

open(p, 'w', encoding='utf-8').write(s)
print('wired. length', original_len, '->', len(s))
