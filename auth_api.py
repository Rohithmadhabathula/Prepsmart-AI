"""Flask account endpoints. Browser receives an opaque HttpOnly session cookie."""
import os
import logging
from flask import Blueprint, g, jsonify, request
from auth_store import AuthError, Store, SESSION_SECONDS, secure_mode, academic_details
auth_api=Blueprint('auth_api',__name__)
COOKIE='prepsmart_session'
logger=logging.getLogger(__name__)
_store=None

def store():
    global _store
    if _store is None:
        db=Store();db.init();_store=db
    return _store

def error(message,status):
    return jsonify(error=message),status

def make_session(user):
    response=jsonify(user={**user,'paused':store().paused()})
    response.set_cookie(COOKIE,store().issue(user['id']),max_age=SESSION_SECONDS,httponly=True,
                        secure=bool(os.environ.get('VERCEL')) or os.environ.get('PREPSMART_HTTPS')=='1',samesite='Lax',path='/')
    return response

# Account settings, study assistance and presentation creation/preparation only.
STUDY_PATHS = {
    '/api/auth/session', '/api/auth/logout', '/api/auth/password', '/api/auth/profile',
    '/api/auth/feedback', '/api/auth/academics', '/api/doom/chat', '/api/ppt/status', '/api/ppt/generate',
    '/api/ppt/image', '/api/ppt/images', '/api/ppt/prepare', '/api/ppt/import-legacy',
    '/api/ppt/evaluate',
    '/api/auth/announcements',
}

def account_gate():
    if not request.path.startswith('/api/'):return None
    if not secure_mode():
        if request.path.startswith(('/api/auth/','/api/admin/')) and request.path!='/api/auth/status':
            return error('Server accounts are disabled in local demo mode.',403)
        return None
    # No private services, account info or upstream AI work without a valid session.
    if request.path in ('/api/health','/api/auth/status','/api/auth/login','/api/auth/register'):
        return None
    try:g.ps_user=store().session(request.cookies.get(COOKIE))
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)
    if not g.ps_user:return error('Sign in to continue.',401)
    if request.path.startswith('/api/admin/') and g.ps_user['role']!='admin':
        return error('Administrator access required.',403)
    if g.ps_user['access'] != 'full' and request.path not in STUDY_PATHS:
        return error('This module requires age 18 or older and an education level above Class 10. You can use Doom and AI PPT Maker.',403)
    if request.path.split('/')[2] in g.ps_user.get('paused',[]):
        return jsonify(error='This module is temporarily paused.',code='module_paused'),503
    if (request.method=='POST' or request.path=='/api/jobs/live') and not request.path.startswith(('/api/auth/','/api/admin/')):
        try:
            if not store().limit('module:'+g.ps_user['id'],60,60):return error('Too many module requests. Try again shortly.',429)
            if request.path in ('/api/avatar/talk','/api/avatar/heygen-token'):
                if not store().limit('avatar:'+g.ps_user['id'],12,3600):return error('Hourly avatar pilot limit reached. Audio mode remains available.',429)
                cap=max(1,min(1000,int(os.environ.get('PREPSMART_AVATAR_DAILY_LIMIT','30'))))
                if not store().limit('avatar:all',cap,86400):return error('Daily avatar pilot limit reached. Audio mode remains available.',429)
        except Exception as exc:
            logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
            return error('Account service unavailable.',503)
    return None

def body():
    d=request.get_json(silent=True)
    return d if isinstance(d,dict) else {}

@auth_api.get('/api/auth/status')
def status():
    return jsonify(mode='server' if secure_mode() else 'demo')

@auth_api.post('/api/auth/register')
def register():
    d=body()
    try:
        db=store()
        if not db.limit('register:'+str(request.remote_addr),20):return error('Too many registration attempts. Try later.',429)
        user=db.create(d.get('email'),d.get('name'),d.get('password'),d.get('domain',''),
                       academics=academic_details(d.get('age'),d.get('education')))
        return make_session(user)
    except AuthError as e:return error(str(e),400)
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)

@auth_api.post('/api/auth/login')
def login():
    d=body()
    try:
        db=store()
        if not db.limit('login:'+str(request.remote_addr),80) or not db.limit('login-email:'+str(d.get('email','')).strip().lower()[:254],10):return error('Too many attempts. Try again later.',429)
        return make_session(db.authenticate(d.get('email'),d.get('password')))
    except AuthError as e:return error(str(e),401)
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)

@auth_api.get('/api/auth/session')
def session():
    return jsonify(user=g.ps_user)

@auth_api.post('/api/auth/logout')
def logout():
    store().revoke(request.cookies.get(COOKIE))
    response=jsonify(ok=True);response.delete_cookie(COOKIE,path='/');return response

@auth_api.post('/api/auth/academics')
def academics():
    d=body()
    try:
        return jsonify(user=store().complete_academics(g.ps_user['id'],d.get('age'),d.get('education')))
    except AuthError as e:return error(str(e),400)
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)

@auth_api.post('/api/auth/profile')
def profile():
    try:return jsonify(user=store().profile(g.ps_user['id'],body()))
    except AuthError as e:return error(str(e),400)
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)

@auth_api.post('/api/auth/password')
def password():
    d=body()
    if not store().limit('password:'+g.ps_user['id'],10):return error('Too many attempts. Try later.',429)
    try:
        store().change_password(g.ps_user,d.get('current'),d.get('password'))
        return make_session(g.ps_user)
    except AuthError as e:return error(str(e),400)
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)

@auth_api.get('/api/admin/users')
def users():
    try:
        db=store()
        from ppt_ai import runtime_status
        ai=runtime_status()
        services={'Cloud AI':bool(ai['configured'] and ai['provider'] in ('groq','openrouter')),
                  'Job search':True,'Avatars':True}
        details={'AI':(f"{ai['provider']} / {ai['model']} configured" if ai['configured'] else 'No supported AI provider configured'),
                 'Job search':'Public feeds; live availability varies',
                 'Avatars':'Browser animated avatars and browser voice; no paid provider required'}
        return jsonify(users=db.list_users(),events=db.recent_actions(),services=services,service_details=details,**db.overview())
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)

@auth_api.post('/api/admin/users/status')
def user_status():
    d=body()
    if not isinstance(d.get('id'),str) or type(d.get('active')) is not bool:return error('Invalid user status.',400)
    try:store().set_active(d['id'],d['active'],g.ps_user['id']);return jsonify(ok=True)
    except AuthError as e:return error(str(e),400)
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)

@auth_api.post('/api/admin/users/action')
def admin_action():
    d=body()
    if not isinstance(d.get('id'),str) or d.get('action') not in ('reset_details','sign_out'):
        return error('Invalid account action.',400)
    try:
        store().manage_user(d['id'],d['action'],g.ps_user['id'])
        return jsonify(ok=True)
    except AuthError as e:return error(str(e),400)
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)

@auth_api.post('/api/admin/module')
def update_module():
    d=body()
    try:
        store().module_status(d.get('module'),d.get('enabled'),g.ps_user['id'])
        return jsonify(ok=True)
    except AuthError as e:return error(str(e),400)
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)

@auth_api.post('/api/auth/feedback')
def feedback():
    try:
        uid=g.ps_user['id']
        if not store().limit('feedback:'+uid,5,3600):return error('Please try again later.',429)
        store().send_feedback(uid,body().get('message'))
        return jsonify(ok=True)
    except AuthError as e:return error(str(e),400)
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)

@auth_api.post('/api/admin/feedback')
def review_feedback():
    d=body()
    if type(d.get('resolved')) is not bool or not isinstance(d.get('id'),str):
        return error('Invalid feedback update.',400)
    try:
        store().resolve_feedback(d['id'],d['resolved'],g.ps_user['id'])
        return jsonify(ok=True)
    except AuthError as e:return error(str(e),400)
    except Exception as exc:
        logger.error('Account service failure: endpoint=%s exception=%s', request.endpoint, type(exc).__name__)
        return error('Account service unavailable.',503)

@auth_api.get('/api/auth/announcements')
def published_announcements():
    try:return jsonify(announcements=store().announcements(g.ps_user['access']))
    except Exception:return error('Announcement service unavailable.',503)

@auth_api.get('/api/admin/announcements')
def admin_announcements():
    try:return jsonify(announcements=store().announcements())
    except Exception:return error('Announcement service unavailable.',503)

@auth_api.post('/api/admin/announcements')
def save_announcement():
    try:return jsonify(id=store().save_announcement(body(),g.ps_user['id']))
    except AuthError as e:return error(str(e),400)
    except Exception:return error('Announcement service unavailable.',503)

@auth_api.post('/api/admin/announcements/delete')
def delete_announcement():
    try:
        store().delete_announcement(body().get('id'),g.ps_user['id'])
        return jsonify(ok=True)
    except AuthError as e:return error(str(e),400)
    except Exception:return error('Announcement service unavailable.',503)

def init_auth(app):
    app.register_blueprint(auth_api)
    app.before_request(account_gate)
    @app.after_request
    def private_cache(response):
        if request.path.startswith('/api/') and secure_mode():response.headers['Cache-Control']='no-store'
        return response
