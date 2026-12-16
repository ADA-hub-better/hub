"""Builds site/demo/seed.json: the studio set-up from the migrations plus made-up sample families.
Dates are written relative to BASE; the demo shifts them to today when it first loads."""
import json, re, random, sqlite3, uuid, datetime as dt, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
mig = root / 'supabase' / 'migrations'
random.seed(7)
BASE = dt.date(2026, 12, 16)  # a Wednesday
U = lambda: str(uuid.uuid4())
iso = lambda d: d.isoformat()

db = sqlite3.connect(':memory:')
db.execute('create table automations (key, flow, name, description, channel, audience, subject, body, sort)')
db.execute('create table skills (discipline, level, name, sort)')
sql3 = (mig / '0003_automations_skills.sql').read_text().replace('public.', '')
for stmt in [s for s in sql3.split(';\n') if 'insert into' in s]:
    db.execute(stmt[stmt.index('insert into'):])
autos = [dict(zip(['key', 'flow', 'name', 'description', 'channel', 'audience', 'subject', 'body', 'sort'], r)) for r in db.execute('select * from automations')]
for a in autos: a.update(mode='record', approved_by=None, approved_at=None)
skills = [dict(id=U(), discipline=r[0], level=r[1], name=r[2], sort=r[3]) for r in db.execute('select * from skills')]

sql2 = (mig / '0002_studio_seed.sql').read_text()
ages = [dict(id=a, name=b, label=c, sort=int(d)) for a, b, c, d in re.findall(r"\('(\w+)','([^']+)','([^']+)',(\d+)\)", sql2.split('insert into public.age_groups')[1].split(';')[0])]
progs = []
for n, d, s, c, o in re.findall(r"\('([^']+)','(\w+)','([\w-]+)','(#\w+)',(\d+)\)", sql2.split('insert into public.programs')[1].split(';')[0]):
    progs.append(dict(id=U(), name=n, discipline=d, stream=s, colour=c, active=True, sort=int(o)))
pid = {p['name']: p['id'] for p in progs}
classes = []
for age, day, st, et, name, prog in re.findall(r"\('(\w+)',(\d),'([\d:]+)','([\d:]+)','([^']+)','([^']+)'\)", sql2):
    classes.append(dict(id=U(), program_id=pid[prog], age_group=age, name=name, day=int(day), start_time=st + ':00', end_time=et + ':00', room=None, teacher_id=None, capacity=10 if age == 'tiny' else 14, active=True))
studio = json.loads('{' + ','.join(f'"{k}":{json.dumps(int(v) if v.isdigit() else v)}' for k, v in re.findall(r"'(\w+)','([^']*)'", sql2.split("jsonb_build_object(")[1].split('));')[0])) + '}')
studio['makeup_weeks'] = int(studio.get('makeup_weeks', 8))

staff = [dict(id=U(), user_id=None, email='demo@ascendance.local', name='Demo Owner', role='owner', mobile='0400 000 000', active=True)]
for n, r in [('Ava Teacher', 'teacher'), ('Mia Coach', 'teacher'), ('Zoe Front Desk', 'desk')]:
    staff.append(dict(id=U(), user_id=None, email=n.split()[0].lower() + '@example.com', name=n, role=r, mobile=None, active=True))
for c in classes: c['teacher_id'] = random.choice(staff[1:3])['id']
plans = [dict(id=U(), name='1 class a week', classes_per_week=1, weekly_price=35, active=True, sort=1),
         dict(id=U(), name='2 classes a week (demo price)', classes_per_week=2, weekly_price=55, active=True, sort=2),
         dict(id=U(), name='Unlimited (demo price)', classes_per_week=None, weekly_price=75, active=True, sort=3)]

PF = ['Jane', 'Sarah', 'Emma', 'Olivia', 'Kate', 'Lisa', 'Megan', 'Rachel', 'Tom', 'Daniel', 'Priya', 'Mei', 'Hannah', 'Chloe', 'Laura', 'Nicole', 'Amy', 'Jess', 'Ben', 'Sophie']
LN = ['Sample', 'Example', 'Tester', 'Demo', 'Placeholder', 'Mockford', 'Fictional', 'Pretend', 'Trialson', 'Madeup', 'Stand-in', 'Dummy', 'Specimen', 'Prototype']
KF = ['Leo', 'Mia', 'Isla', 'Ruby', 'Ava', 'Zara', 'Lily', 'Grace', 'Ella', 'Matilda', 'Harper', 'Ivy', 'Willow', 'Sienna', 'Noah', 'Max', 'Charlotte', 'Poppy', 'Evie', 'Aria', 'Frankie', 'Layla', 'Billie', 'Hazel']
YEARS = ['Pre', 'K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']
groups = {'Pre': ['tiny'], 'K': ['shooting', 'open'], '1': ['shooting', 'open'], '2': ['shooting', 'open']}
def gfor(y):
    if y in groups: return groups[y]
    n = int(y); return ['shining', 'y3to12', 'open'] if n <= 5 else ['future', 'futureall', 'y3to12', 'open'] if n <= 8 else ['all', 'futureall', 'y3to12', 'open']
fams, studs, mems, enrols, att, trials = [], [], [], [], [], []
def dob_for(y):
    age = 4 if y == 'Pre' else 5 if y == 'K' else 5 + int(y)
    return iso(BASE - dt.timedelta(days=age * 365 + random.randint(0, 360)))
def nextday(day, frm):
    d = frm
    while d.weekday() != day: d += dt.timedelta(days=1)
    return d
for i in range(120):
    pl = LN[i % len(LN)]
    f = dict(id=U(), parent_first=PF[i % len(PF)], parent_last=pl, email=f'{PF[i % len(PF)].lower()}.{pl.lower()}@example.com', mobile=f'0400 {100 + i:03d} {200 + i:03d}', mobile2=None, suburb=random.choice(['Caringbah', 'Cronulla', 'Miranda', 'Gymea', 'Woolooware', 'Sylvania']), source=random.choice(['Google', 'Friend or family', 'Instagram']), notes=None, status='active', created_at=iso(BASE - dt.timedelta(days=random.randint(40, 600))) + 'T09:00:00Z')
    fams.append(f)
    for k in range(1 if random.random() < .7 else 2):
        y = random.choice(YEARS)
        s = dict(id=U(), family_id=f['id'], first=KF[(i * 2 + k) % len(KF)], last=pl, dob=dob_for(y), school_year=y, medical='Asthma: puffer in bag' if random.random() < .08 else None, media_ok=random.random() > .1, status='active', created_at=f['created_at'])
        studs.append(s)
        plan = random.choice(plans)
        mems.append(dict(id=U(), student_id=s['id'], plan_id=plan['id'], start_date=f['created_at'][:10], end_date=None, status='active', created_at=f['created_at']))
        opts = [c for c in classes if c['age_group'] in gfor(y)]
        for c in random.sample(opts, min(len(opts), plan['classes_per_week'] or 2)):
            enrols.append(dict(id=U(), student_id=s['id'], class_id=c['id'], start_date=f['created_at'][:10], end_date=None, created_at=f['created_at']))
# three weeks of rolls (not today)
for e in enrols:
    c = next(x for x in classes if x['id'] == e['class_id'])
    for w in range(1, 4):
        d = nextday(c['day'], BASE - dt.timedelta(days=7 * w))
        if d >= BASE: continue
        att.append(dict(id=U(), student_id=e['student_id'], class_id=c['id'], date=iso(d), status='present' if random.random() > .12 else 'absent', at=iso(d) + 'T07:00:00Z', by=None))
makeups = [dict(id=U(), student_id=a['student_id'], missed_class_id=a['class_id'], missed_date=a['date'], booked_class_id=None, booked_date=None, status='owed', expires_on=iso(dt.date.fromisoformat(a['date']) + dt.timedelta(weeks=8)), created_at=a['at']) for a in att if a['status'] == 'absent']
# class passes
for i, (off, status, y) in enumerate([(-1, 'attended', 'K'), (0, 'booked', '3'), (2, 'booked', 'Pre'), (-9, 'attended', '6'), (-10, 'no_show', '1'), (-20, 'joined', '4'), (-25, 'not_joining', '8')]):
    f = dict(id=U(), parent_first=['Alex', 'Jordan', 'Sam', 'Casey', 'Robin', 'Taylor', 'Morgan'][i], parent_last='Newfamily', email=None, mobile=f'0411 {300 + i:03d} {400 + i:03d}', mobile2=None, suburb='Caringbah', source='Google', notes=None, status='active' if status == 'joined' else 'lead' if status == 'not_joining' else 'trial', created_at=iso(BASE + dt.timedelta(days=off - 3)) + 'T09:00:00Z')
    fams.append(f)
    s = dict(id=U(), family_id=f['id'], first=['Remy', 'Juno', 'Indie', 'Kai', 'Ollie', 'Margot', 'Elsie'][i], last='Newfamily', dob=dob_for(y), school_year=y, medical=None, media_ok=True, status='active' if status == 'joined' else 'past' if status == 'not_joining' else 'trial', created_at=f['created_at'])
    studs.append(s)
    start = BASE + dt.timedelta(days=off)
    fc = [c for c in classes if c['age_group'] in gfor(y)]
    first = min(fc, key=lambda c: (nextday(c['day'], start), c['start_time']))
    trials.append(dict(id=U(), family_id=f['id'], student_id=s['id'], first_class_id=first['id'], pass_start=iso(start), pass_end=iso(start + dt.timedelta(days=6)), status=status, outcome_note='Chose another activity' if status == 'not_joining' else None, follow_up_on=None, created_by=staff[0]['id'], created_at=f['created_at']))
    if status in ('attended', 'joined'):
        d = nextday(first['day'], start)
        if d < BASE: att.append(dict(id=U(), student_id=s['id'], class_id=first['id'], date=iso(d), status='trial', at=iso(d) + 'T07:00:00Z', by=None))
    if status == 'joined':
        mems.append(dict(id=U(), student_id=s['id'], plan_id=plans[0]['id'], start_date=iso(start + dt.timedelta(days=6)), end_date=None, status='active', created_at=f['created_at']))
        enrols.append(dict(id=U(), student_id=s['id'], class_id=first['id'], start_date=iso(start + dt.timedelta(days=6)), end_date=None, created_at=f['created_at']))
# a hold, a cancellation and a plan change waiting on signatures
def tok(): return uuid.uuid4().hex + uuid.uuid4().hex[:4]
h_s = studs[2]; h_f = next(f for f in fams if f['id'] == h_s['family_id'])
hold = dict(id=U(), ref='HLD-0001', family_id=h_f['id'], student_ids=[h_s['id']], reason='travel', reason_note='Family trip', start_date=iso(BASE + dt.timedelta(days=5)), end_date=iso(BASE + dt.timedelta(days=33)), cert_needed=False, status='sent', taken_by=staff[3]['id'], created_at=iso(BASE - dt.timedelta(days=3)) + 'T09:00:00Z')
c_s = studs[5]; c_f = next(f for f in fams if f['id'] == c_s['family_id']); c_s['status'] = 'cancelling'
canc = dict(id=U(), ref='CX-0001', family_id=c_f['id'], student_ids=[c_s['id']], reason='Timing', reason_note='Saturday sport clashes', notice_start=iso(BASE - dt.timedelta(days=20)), last_payment=iso(BASE + dt.timedelta(days=10)), last_class=iso(BASE + dt.timedelta(days=4)), status='signed', taken_by=staff[0]['id'], created_at=iso(BASE - dt.timedelta(days=20)) + 'T09:00:00Z')
sr = [dict(id=U(), token=tok(), kind='hold', record_id=hold['id'], family_id=h_f['id'], title='Membership hold (HLD-0001)', lines=[['Student', h_s['first'] + ' ' + h_s['last']], ['Reason', 'Going away']], terms='I ask Ascendance Academy to pause the membership above for the dates shown. Billing pauses from the start date and restarts automatically on the end date.', status='open', signed_name=None, signature=None, signed_at=None, created_at=hold['created_at']),
      dict(id=U(), token=tok(), kind='cancel', record_id=canc['id'], family_id=c_f['id'], title='Membership cancellation (CX-0001)', lines=[['Student', c_s['first'] + ' ' + c_s['last']]], terms='I give Ascendance Academy notice to cancel the membership above.', status='signed', signed_name=c_f['parent_first'] + ' ' + c_f['parent_last'], signature=None, signed_at=iso(BASE - dt.timedelta(days=19)) + 'T10:00:00Z', created_at=canc['created_at'])]
for s in studs:
    if s['status'] == 'cancelling':
        for m in mems:
            if m['student_id'] == s['id']: m['status'] = 'cancelling'
stars = []
for s in studs:
    for k in random.sample(skills, random.randint(0, 9)): stars.append(dict(student_id=s['id'], skill_id=k['id'], achieved_on=iso(BASE - dt.timedelta(days=random.randint(1, 120))), by=None))
tasks = [dict(id=U(), title='Call back about Saturday classes', due=iso(BASE), family_id=fams[7]['id'], assigned_to=staff[3]['id'], done=False, done_at=None, created_by=staff[0]['id'], created_at=iso(BASE) + 'T01:00:00Z'),
         dict(id=U(), title='Order more junior uniforms', due=iso(BASE + dt.timedelta(days=2)), family_id=None, assigned_to=None, done=False, done_at=None, created_by=staff[0]['id'], created_at=iso(BASE) + 'T01:00:00Z')]
seed = dict(base=iso(BASE), seq=dict(hold=1, cancel=1, change=0), staff=staff, settings=[dict(key='studio', value=studio)], age_groups=ages, programs=progs, classes=classes, plans=plans,
            families=fams, students=studs, memberships=mems, enrolments=enrols, attendance=att, makeups=makeups, trials=trials, holds=[hold], cancellations=[canc], changes=[],
            sign_requests=sr, skills=skills, student_skills=stars, automations=autos, outbox=[], tasks=tasks, notes=[], audit=[])
(root / 'site' / 'demo' / 'seed.json').write_text(json.dumps(seed, separators=(',', ':')))
print({k: len(v) for k, v in seed.items() if isinstance(v, list)})
