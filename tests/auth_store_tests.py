"""SQLite account tests, no external dependency or paid API."""
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from auth_store import Store, AuthError, verify_password, token_digest

class Accounts(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.db=Store(database_url='',path=Path(self.tmp.name)/'test.sqlite3')
        self.db.init()
        self.user=self.db.create('sample@example.test','Sample','Correct-password-123','Data analyst')
    def tearDown(self):self.tmp.cleanup()
    def test_password_and_session_not_plaintext(self):
        with self.db.db() as c:
            row=c.execute('SELECT password_hash FROM ps_users').fetchone()
            self.assertNotIn('Correct-password-123',row['password_hash'])
            self.assertTrue(verify_password('Correct-password-123',row['password_hash']))
        token=self.db.issue(self.user['id'])
        with self.db.db() as c:self.assertEqual(c.execute('SELECT digest FROM ps_sessions').fetchone()['digest'],token_digest(token))
        self.assertEqual(self.db.session(token)['id'],self.user['id'])
        self.db.revoke(token);self.assertIsNone(self.db.session(token))
    def test_wrong_password_duplicate_and_validation(self):
        with self.assertRaises(AuthError):self.db.authenticate('sample@example.test','Wrong-password-123')
        with self.assertRaises(AuthError):self.db.create('SAMPLE@example.test','Duplicate','Another-password-123')
        with self.assertRaises(AuthError):self.db.create('bad','Name','Another-password-123')
        with self.assertRaises(AuthError):self.db.create('new@example.test','Name','short')
    def test_disable_revokes_sessions_and_protects_admin(self):
        token=self.db.issue(self.user['id']);self.db.set_active(self.user['id'],False)
        self.assertIsNone(self.db.session(token))
        with self.assertRaises(AuthError):self.db.authenticate(self.user['email'],'Correct-password-123')
        self.db.set_active(self.user['id'],True)
        self.assertEqual(self.db.authenticate(self.user['email'],'Correct-password-123')['id'],self.user['id'])
        admin=self.db.create('admin@example.test','Admin','Administrator-123',role='admin')
        with self.assertRaises(AuthError):self.db.set_active(admin['id'],False)
    def test_profile_and_password_rotation(self):
        token=self.db.issue(self.user['id'])
        update=self.db.profile(self.user['id'],{'name':'New name','domain':'Analyst','role':'admin','profile':{'targetRole':'Analyst','password':'no'}})
        self.assertEqual(update['role'],'user');self.assertNotIn('password',update['profile'])
        self.db.change_password(update,'Correct-password-123','Changed-password-456')
        self.assertIsNone(self.db.session(token))
        self.assertEqual(self.db.authenticate(self.user['email'],'Changed-password-456')['name'],'New name')
    def test_rate_limit_and_admin_listing(self):
        self.assertTrue(self.db.limit('key',2));self.assertTrue(self.db.limit('key',2));self.assertFalse(self.db.limit('key',2))
        row=self.db.list_users()[0];self.assertNotIn('password_hash',row);self.assertNotIn('profile',row)

if __name__=='__main__':unittest.main()
