"""Create an admin with an explicitly provided password; no default account."""
import getpass
from server import _load_local_env
from auth_store import Store, AuthError

def main():
    _load_local_env()
    db=Store();db.init()
    email=input('Administrator email: ').strip()
    name=input('Administrator name: ').strip()
    password=getpass.getpass('Password (at least 12 characters): ')
    if password!=getpass.getpass('Confirm password: '):raise SystemExit('Passwords do not match.')
    try:db.create(email,name,password,'Administrator',role='admin')
    except AuthError as e:raise SystemExit(str(e))
    print('Administrator created. Use normal Sign In to access Admin Dashboard.')

if __name__=='__main__':main()
