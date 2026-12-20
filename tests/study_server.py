"""Isolated real Flask server and slide examples for the browser test."""
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
os.environ.pop('VERCEL',None)
os.environ.update(PREPSMART_AUTH_REQUIRED='1',PREPSMART_LOCAL_PREVIEW='1',DATABASE_URL='')
from server import app
from auth_api import store
from werkzeug.serving import make_server

def deck(dest):
    with ZipFile(dest,'w',ZIP_DEFLATED) as z:
        z.writestr('ppt/presentation.xml','<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst><p:sldId r:id="B"/><p:sldId r:id="A"/><p:sldId r:id="C"/></p:sldIdLst></p:presentation>')
        z.writestr('ppt/_rels/presentation.xml.rels','<Relationships>'+''.join(
            f'<Relationship Id="{key}" Target="slides/slide{i}.xml" Type="urn:test/slide"/>' for i,key in enumerate('ABC',1))+'</Relationships>')
        for i,lines in enumerate([['Applications','A &amp; B'],['Water use','We saved 50 litres'],[]],1):
            z.writestr(f'ppt/slides/slide{i}.xml','<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><p:sp>'+''.join(
                f'<a:p><a:r><a:t>{line}</a:t></a:r></a:p>' for line in lines)+'</p:sp></p:sld>')
        z.writestr('ppt/slides/_rels/slide2.xml.rels','<Relationships><Relationship Id="N" Type="urn:type/notesSlide" Target="../notesSlides/notesSlide2.xml"/></Relationships>')
        z.writestr('ppt/notesSlides/notesSlide2.xml','<p:notes xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><a:p><a:t>Explain the water meter.</a:t></a:p></p:sp></p:notes>')

if __name__=='__main__':
    with TemporaryDirectory() as tmp:
        os.environ['PREPSMART_AUTH_DB']=str(Path(tmp)/'demo.db')
        deck(Path(sys.argv[1]))
        db=store()
        db.create('admin@example.test','Test administrator','Test-account-1234',role='admin')
        db.create('legacy@example.test','Previous user','Test-account-1234')
        server=make_server('127.0.0.1',0,app,threaded=True)
        os.environ['PORT']=str(server.server_port)
        print(f'http://127.0.0.1:{server.server_port}',flush=True)
        server.serve_forever()
