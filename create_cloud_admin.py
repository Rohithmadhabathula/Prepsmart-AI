"""Bootstrap the production database from a trusted local computer, without saving credentials."""
import getpass
from auth_store import Store, AuthError

def main():
    url=getpass.getpass('Neon PostgreSQL connection string (hidden): ').strip()
    if not url.startswith(('postgresql://','postgres://')) or 'sslmode=require' not in url:
        raise SystemExit('Use the Neon PostgreSQL connection string with sslmode=require. No database changes made.')
    try:
        db=Store(database_url=url);db.init()
    except Exception:
        raise SystemExit('Database connection or initialization failed. Check the connection string and network. Credentials not printed.')
    print('PASS: PostgreSQL connected and account tables initialized.')
    email=input('Administrator email: ').strip();name=input('Administrator name: ').strip()
    password=getpass.getpass('Administrator password (12 or more characters): ')
    if password!=getpass.getpass('Confirm administrator password: '):raise SystemExit('Passwords do not match.')
    try:db.create(email,name,password,'Administrator',role='admin')
    except AuthError as e:raise SystemExit(str(e))
    except Exception:raise SystemExit('Administrator creation failed. No credentials printed.')
    print('PASS: Cloud administrator created. Local demo accounts are not migrated.')
if __name__=='__main__':main()
