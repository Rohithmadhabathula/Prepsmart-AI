"""Persistent accounts and opaque sessions. SQLite local; PostgreSQL hosted."""
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
import uuid
from contextlib import contextmanager
from pathlib import Path

PROFILE_FIELDS = {'targetRole':150,'phone':60,'location':200,'linkedinUrl':500,'githubUrl':500,
                  'summary':2500,'institution':500,'degree':300,'year':100,'gpa':100,
                  'languages':1000,'tools':1500}
SESSION_SECONDS = 7 * 24 * 3600

class AuthError(Exception):
    pass

def secure_mode():
    return bool(os.environ.get('VERCEL')) or os.environ.get('PREPSMART_AUTH_REQUIRED') == '1'

def clean_email(value):
    if not isinstance(value,str) or len(value)>254:
        raise AuthError('Enter a valid email address.')
    value=value.strip().lower()
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',value):
        raise AuthError('Enter a valid email address.')
    return value

def clean_text(value,maxlen,required=False):
    if not isinstance(value,str) or len(value)>maxlen or (required and not value.strip()):
        raise AuthError('Invalid or missing account information.')
    return value.strip()

def password_hash(password):
    if not isinstance(password,str) or not 12<=len(password)<=256:
        raise AuthError('Use a password of 12 to 256 characters.')
    salt=secrets.token_bytes(16)
    digest=hashlib.scrypt(password.encode(),salt=salt,n=32768,r=8,p=1,maxmem=64*1024*1024)
    return 'scrypt$'+salt.hex()+'$'+digest.hex()

def verify_password(password,stored):
    if not isinstance(password,str) or len(password)>256:return False
    try:
        alg,salt,digest=stored.split('$')
        if alg!='scrypt':return False
        candidate=hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=32768,r=8,p=1,maxmem=64*1024*1024)
        return hmac.compare_digest(candidate,bytes.fromhex(digest))
    except (ValueError,TypeError):return False

# Constant-work verification for unknown accounts.
DUMMY='scrypt$'+'00'*16+'$'+'00'*64
def token_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

MODULES = ('ppt','doom','interview','gd','jam','resume','jobs')
LEVELS = ('school', 'higher_secondary', 'diploma', 'undergraduate', 'postgraduate', 'graduate', 'other')
USER_SELECT = "SELECT u.*, a.age_band, a.education FROM ps_users u LEFT JOIN ps_academics a ON a.user_id=u.id"

def academic_details(age, education):
    if type(age) is not int or not 1 <= age <= 120:
        raise AuthError('Enter your age in whole years, from 1 to 120.')
    if education not in LEVELS:
        raise AuthError('Select your current education level.')
    # Access requires only the threshold. Never store the number or a birth date.
    return ('under18' if age < 18 else 'adult', education)

def access_details(row):
    if row['role'] == 'admin':
        return {'access': 'full'}
    band, level = row['age_band'], row['education']
    if band not in ('adult', 'under18') or level not in LEVELS:
        return {'access': 'pending'}
    return {'age_band': band, 'education': level,
            'access': 'student' if band == 'under18' or level == 'school' else 'full'}

class Store:
    def __init__(self, database_url=None, path=None):
        self.url=database_url if database_url is not None else os.environ.get('DATABASE_URL','')
        if database_url is None and os.environ.get('PREPSMART_LOCAL_PREVIEW')=='1' and not os.environ.get('VERCEL'):
            self.url=''
        self.postgres=bool(self.url)
        if os.environ.get('VERCEL') and not self.postgres:
            raise RuntimeError('Persistent PostgreSQL database is not configured.')
        self.path=Path(path or os.environ.get('PREPSMART_AUTH_DB') or Path(__file__).parent/'private_data'/'accounts.sqlite3')

    @contextmanager
    def db(self):
        if self.postgres:
            import psycopg
            from psycopg.rows import dict_row
            conn=psycopg.connect(self.url,connect_timeout=5,row_factory=dict_row)
        else:
            self.path.parent.mkdir(parents=True,exist_ok=True)
            conn=sqlite3.connect(self.path,timeout=10)
            conn.row_factory=sqlite3.Row
            conn.execute('PRAGMA foreign_keys=ON')
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def q(self,conn,sql,args=()):
        return conn.execute(sql.replace('?','%s') if self.postgres else sql,args)

    def init(self):
        with self.db() as c:
            self.q(c,"CREATE TABLE IF NOT EXISTS ps_users (id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,name TEXT NOT NULL,domain TEXT NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('user','admin')),active INTEGER NOT NULL DEFAULT 1,created BIGINT NOT NULL,profile TEXT NOT NULL DEFAULT '{}')")
            self.q(c,"CREATE TABLE IF NOT EXISTS ps_academics (user_id TEXT PRIMARY KEY REFERENCES ps_users(id) ON DELETE CASCADE,age_band TEXT NOT NULL,education TEXT NOT NULL)")
            self.q(c,"CREATE TABLE IF NOT EXISTS ps_paused (module TEXT PRIMARY KEY)")
            self.q(c,"CREATE TABLE IF NOT EXISTS ps_feedback (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES ps_users(id) ON DELETE CASCADE,body TEXT NOT NULL,created BIGINT NOT NULL,resolved INTEGER NOT NULL DEFAULT 0)")
            self.q(c,"CREATE TABLE IF NOT EXISTS ps_admin_events (id TEXT PRIMARY KEY,actor TEXT NOT NULL,target TEXT NOT NULL,action TEXT NOT NULL,created BIGINT NOT NULL)")
            self.q(c,"CREATE TABLE IF NOT EXISTS ps_sessions (digest TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES ps_users(id) ON DELETE CASCADE,expires BIGINT NOT NULL)")
            self.q(c,"CREATE TABLE IF NOT EXISTS ps_rate (bucket TEXT PRIMARY KEY,count INTEGER NOT NULL,expires BIGINT NOT NULL)")
            self.q(c,"CREATE INDEX IF NOT EXISTS ps_sessions_user ON ps_sessions(user_id)")
            self.q(c,"CREATE TABLE IF NOT EXISTS ps_announcements (id TEXT PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL,audience TEXT NOT NULL,published INTEGER NOT NULL DEFAULT 0,created BIGINT NOT NULL,updated BIGINT NOT NULL)")

    def announcements(self, access=None):
        with self.db() as c:
            if access is None:
                rows=self.q(c,'SELECT * FROM ps_announcements ORDER BY updated DESC LIMIT 200').fetchall()
            else:
                audience='adult' if access=='full' else 'study'
                rows=self.q(c,"SELECT id,title,body,updated FROM ps_announcements WHERE published=1 AND audience IN ('all',?) ORDER BY updated DESC LIMIT 30",(audience,)).fetchall()
            return [dict(row) for row in rows]

    def save_announcement(self, data, actor):
        title=clean_text(data.get('title'),150,True)
        body=clean_text(data.get('body'),3000,True)
        audience=data.get('audience')
        published=data.get('published')
        if audience not in ('all','adult','study') or type(published) is not bool:
            raise AuthError('Invalid announcement audience or status.')
        uid=data.get('id')
        now=int(time.time())
        with self.db() as c:
            if uid is None:
                uid=uuid.uuid4().hex
                self.q(c,'INSERT INTO ps_announcements(id,title,body,audience,published,created,updated) VALUES(?,?,?,?,?,?,?)',(uid,title,body,audience,int(published),now,now))
            else:
                if not isinstance(uid,str):raise AuthError('Invalid announcement ID.')
                cur=self.q(c,'UPDATE ps_announcements SET title=?,body=?,audience=?,published=?,updated=? WHERE id=?',(title,body,audience,int(published),now,uid))
                if cur.rowcount!=1:raise AuthError('Announcement not found.')
            self.q(c,'INSERT INTO ps_admin_events(id,actor,target,action,created) VALUES(?,?,?,?,?)',(uuid.uuid4().hex,actor,uid,'announcement_saved',now))
        return uid

    def delete_announcement(self, uid, actor):
        if not isinstance(uid,str):raise AuthError('Invalid announcement ID.')
        with self.db() as c:
            cur=self.q(c,'DELETE FROM ps_announcements WHERE id=?',(uid,))
            if cur.rowcount!=1:raise AuthError('Announcement not found.')
            self.q(c,'INSERT INTO ps_admin_events(id,actor,target,action,created) VALUES(?,?,?,?,?)',(uuid.uuid4().hex,actor,uid,'announcement_deleted',int(time.time())))

    def limit(self,key,maximum,window=900):
        now=int(time.time()); bucket=hashlib.sha256((key+':'+str(now//window)).encode()).hexdigest()
        with self.db() as c:
            self.q(c,'DELETE FROM ps_rate WHERE expires<?',(now,))
            self.q(c,'INSERT INTO ps_rate(bucket,count,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=ps_rate.count+1',(bucket,now+window))
            row=self.q(c,'SELECT count FROM ps_rate WHERE bucket=?',(bucket,)).fetchone()
            return row['count']<=maximum

    @staticmethod
    def public(row):
        if not row:return None
        return {**{k:row[k] for k in ('id','email','name','domain','role','created')},'active':bool(row['active']),'profile':json.loads(row['profile']),**access_details(row)}

    def create(self,email,name,password,domain='',role='user',*,academics=None):
        email=clean_email(email);name=clean_text(name,120,True);domain=clean_text(domain,200)
        if role not in ('user','admin'):raise AuthError('Invalid user role.')
        hashed=password_hash(password); uid=uuid.uuid4().hex
        with self.db() as c:
            cur=self.q(c,'INSERT INTO ps_users(id,email,name,domain,password_hash,role,active,created,profile) VALUES(?,?,?,?,?,?,1,?,?) ON CONFLICT(email) DO NOTHING',(uid,email,name,domain,hashed,role,int(time.time()),'{}'))
            if cur.rowcount!=1:raise AuthError('Account could not be created. Try signing in.')
            if academics is not None:
                self.q(c,'INSERT INTO ps_academics(user_id,age_band,education) VALUES(?,?,?)',(uid,*academics))
            return self.public(self.q(c,USER_SELECT+' WHERE u.id=?',(uid,)).fetchone())

    def complete_academics(self,uid,age,education):
        fields=academic_details(age,education)
        with self.db() as c:
            result=self.q(c,"INSERT INTO ps_academics(user_id,age_band,education) SELECT id,?,? FROM ps_users WHERE id=? AND active=1 AND role='user' ON CONFLICT(user_id) DO NOTHING",(*fields,uid))
            if result.rowcount!=1:raise AuthError('Details already saved. Contact an administrator for corrections.')
            return self.public(self.q(c,USER_SELECT+' WHERE u.id=?',(uid,)).fetchone())

    def authenticate(self,email,password):
        try:email=clean_email(email)
        except AuthError:email=''
        with self.db() as c:
            row=self.q(c,USER_SELECT+' WHERE u.email=?',(email,)).fetchone()
        valid=verify_password(password,row['password_hash'] if row else DUMMY)
        if not valid or not row or not row['active']:raise AuthError('Invalid email or password, or account disabled.')
        return self.public(row)

    def issue(self,uid):
        raw=secrets.token_urlsafe(32); now=int(time.time())
        with self.db() as c:
            self.q(c,'DELETE FROM ps_sessions WHERE expires<?',(now,))
            self.q(c,'INSERT INTO ps_sessions(digest,user_id,expires) VALUES(?,?,?)',(token_digest(raw),uid,now+SESSION_SECONDS))
        return raw

    def session(self,raw):
        if not isinstance(raw,str) or not 30<=len(raw)<=100:return None
        with self.db() as c:
            row=self.q(c,USER_SELECT+' JOIN ps_sessions s ON u.id=s.user_id WHERE s.digest=? AND s.expires>? AND u.active=1',(token_digest(raw),int(time.time()))).fetchone()
            user = self.public(row)
            if user:
                user['paused'] = self.paused(c)
            return user

    def paused(self, conn=None):
        if conn is None:
            with self.db() as c:
                return self.paused(c)
        return [r['module'] for r in self.q(conn,'SELECT module FROM ps_paused').fetchall()]

    def revoke(self,raw):
        if raw:
            with self.db() as c:self.q(c,'DELETE FROM ps_sessions WHERE digest=?',(token_digest(raw),))

    def profile(self,uid,data):
        name=clean_text(data.get('name'),120,True); domain=clean_text(data.get('domain',''),200)
        profile=data.get('profile',{})
        if not isinstance(profile,dict):raise AuthError('Invalid profile.')
        profile={k:clean_text(profile.get(k,''),limit) for k,limit in PROFILE_FIELDS.items()}
        with self.db() as c:
            self.q(c,'UPDATE ps_users SET name=?,domain=?,profile=? WHERE id=? AND active=1',(name,domain,json.dumps(profile),uid))
            return self.public(self.q(c,USER_SELECT+' WHERE u.id=? AND u.active=1',(uid,)).fetchone())

    def change_password(self,user,old,new):
        self.authenticate(user['email'],old)
        hashed=password_hash(new)
        with self.db() as c:
            self.q(c,'UPDATE ps_users SET password_hash=? WHERE id=? AND active=1',(hashed,user['id']))
            self.q(c,'DELETE FROM ps_sessions WHERE user_id=?',(user['id'],))

    def list_users(self):
        with self.db() as c:
            rows=self.q(c,'SELECT u.id,u.email,u.name,u.domain,u.role,u.active,u.created,a.age_band,a.education FROM ps_users u LEFT JOIN ps_academics a ON a.user_id=u.id ORDER BY u.created DESC LIMIT 500').fetchall()
            return [{**{k:r[k] for k in ('id','email','name','domain','role','active','created')},**access_details(r)} for r in rows]

    def set_active(self,uid,active,actor=None):
        self.manage_user(uid,'enable' if active else 'disable',actor)

    def manage_user(self,uid,action,actor):
        if action not in ('disable','enable','sign_out','reset_details'):
            raise AuthError('Invalid account action.')
        with self.db() as c:
            if action in ('disable','enable'):
                cur=self.q(c,"UPDATE ps_users SET active=? WHERE id=? AND role='user'",(int(action=='enable'),uid))
                found = cur.rowcount == 1
            else:
                found = self.q(c,"SELECT id FROM ps_users WHERE id=? AND role='user'",(uid,)).fetchone()
            if not found:raise AuthError('User not found or administrator account protected.')
            if action=='reset_details':
                self.q(c,'DELETE FROM ps_academics WHERE user_id=?',(uid,))
            if action!='enable':
                self.q(c,'DELETE FROM ps_sessions WHERE user_id=?',(uid,))
            if actor:
                self.q(c,'INSERT INTO ps_admin_events(id,actor,target,action,created) VALUES(?,?,?,?,?)',
                       (uuid.uuid4().hex,actor,uid,action,int(time.time())))

    def recent_actions(self):
        with self.db() as c:
            rows=self.q(c,"SELECT a.name AS actor,COALESCE(u.name,e.target) AS target,e.action,e.created FROM ps_admin_events e JOIN ps_users a ON a.id=e.actor LEFT JOIN ps_users u ON u.id=e.target ORDER BY e.created DESC LIMIT 20").fetchall()
            return [dict(row) for row in rows]

    def module_status(self, module, enabled, actor):
        if module not in MODULES or type(enabled) is not bool:
            raise AuthError('Invalid module setting.')
        with self.db() as c:
            if enabled:
                self.q(c,'DELETE FROM ps_paused WHERE module=?',(module,))
            else:
                self.q(c,'INSERT INTO ps_paused(module) VALUES(?) ON CONFLICT(module) DO NOTHING',(module,))
            self.q(c,'INSERT INTO ps_admin_events(id,actor,target,action,created) VALUES(?,?,?,?,?)',
                   (uuid.uuid4().hex,actor,module,'resume_module' if enabled else 'pause_module',int(time.time())))

    def send_feedback(self,uid,message):
        message=clean_text(message,1000,True)
        with self.db() as c:
            self.q(c,'INSERT INTO ps_feedback(id,user_id,body,created) VALUES(?,?,?,?)',
                   (uuid.uuid4().hex,uid,message,int(time.time())))

    def resolve_feedback(self,feedback_id,resolved,actor):
        with self.db() as c:
            row=self.q(c,'SELECT user_id FROM ps_feedback WHERE id=?',(feedback_id,)).fetchone()
            if not row:raise AuthError('Feedback not found.')
            self.q(c,'UPDATE ps_feedback SET resolved=? WHERE id=?',(int(resolved),feedback_id))
            self.q(c,'INSERT INTO ps_admin_events(id,actor,target,action,created) VALUES(?,?,?,?,?)',
                   (uuid.uuid4().hex,actor,row['user_id'],'resolve' if resolved else 'reopen',int(time.time())))

    def overview(self):
        with self.db() as c:
            totals=self.q(c,"""SELECT COUNT(*) AS total,COALESCE(SUM(u.active),0) AS active,
                COUNT(CASE WHEN a.age_band='under18' OR a.education='school' THEN 1 END) AS student,
                COUNT(CASE WHEN a.user_id IS NULL AND u.role='user' THEN 1 END) AS pending
                FROM ps_users u LEFT JOIN ps_academics a ON u.id=a.user_id""").fetchone()
            inbox=self.q(c,"""SELECT f.id,u.name,f.body,f.created,f.resolved FROM ps_feedback f
                JOIN ps_users u ON u.id=f.user_id ORDER BY f.resolved,f.created DESC LIMIT 100""").fetchall()
            return {'counts':dict(totals),'feedback':[dict(r) for r in inbox],'paused':self.paused(c),
                    'database':'PostgreSQL' if self.postgres else 'SQLite'}
