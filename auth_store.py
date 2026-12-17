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
            self.q(c,"CREATE TABLE IF NOT EXISTS ps_sessions (digest TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES ps_users(id) ON DELETE CASCADE,expires BIGINT NOT NULL)")
            self.q(c,"CREATE TABLE IF NOT EXISTS ps_rate (bucket TEXT PRIMARY KEY,count INTEGER NOT NULL,expires BIGINT NOT NULL)")
            self.q(c,"CREATE INDEX IF NOT EXISTS ps_sessions_user ON ps_sessions(user_id)")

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
        return {**{k:row[k] for k in ('id','email','name','domain','role','created')},'active':bool(row['active']),'profile':json.loads(row['profile'])}

    def create(self,email,name,password,domain='',role='user'):
        email=clean_email(email);name=clean_text(name,120,True);domain=clean_text(domain,200)
        if role not in ('user','admin'):raise AuthError('Invalid user role.')
        hashed=password_hash(password); uid=uuid.uuid4().hex
        with self.db() as c:
            cur=self.q(c,'INSERT INTO ps_users(id,email,name,domain,password_hash,role,active,created,profile) VALUES(?,?,?,?,?,?,1,?,?) ON CONFLICT(email) DO NOTHING',(uid,email,name,domain,hashed,role,int(time.time()),'{}'))
            if cur.rowcount!=1:raise AuthError('Account could not be created. Try signing in.')
            return self.public(self.q(c,'SELECT * FROM ps_users WHERE id=?',(uid,)).fetchone())

    def authenticate(self,email,password):
        try:email=clean_email(email)
        except AuthError:email=''
        with self.db() as c:
            row=self.q(c,'SELECT * FROM ps_users WHERE email=?',(email,)).fetchone()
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
            row=self.q(c,'SELECT u.* FROM ps_users u JOIN ps_sessions s ON u.id=s.user_id WHERE s.digest=? AND s.expires>? AND u.active=1',(token_digest(raw),int(time.time()))).fetchone()
            return self.public(row)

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
            return self.public(self.q(c,'SELECT * FROM ps_users WHERE id=? AND active=1',(uid,)).fetchone())

    def change_password(self,user,old,new):
        self.authenticate(user['email'],old)
        hashed=password_hash(new)
        with self.db() as c:
            self.q(c,'UPDATE ps_users SET password_hash=? WHERE id=? AND active=1',(hashed,user['id']))
            self.q(c,'DELETE FROM ps_sessions WHERE user_id=?',(user['id'],))

    def list_users(self):
        with self.db() as c:
            rows=self.q(c,'SELECT id,email,name,domain,role,active,created FROM ps_users ORDER BY created DESC LIMIT 500').fetchall()
            return [{k:r[k] for k in ('id','email','name','domain','role','active','created')} for r in rows]

    def set_active(self,uid,active):
        # Administrator accounts cannot be disabled via this endpoint.
        with self.db() as c:
            cur=self.q(c,"UPDATE ps_users SET active=? WHERE id=? AND role='user'",(int(active),uid))
            if cur.rowcount!=1:raise AuthError('User not found or administrator account protected.')
            if not active:self.q(c,'DELETE FROM ps_sessions WHERE user_id=?',(uid,))
