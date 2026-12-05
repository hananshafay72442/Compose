import io
import json
import unittest
from zipfile import ZipFile
from docx import Document
from sqlalchemy import select
import test_messaging as fixtures
from app.extensions import db
from app.models import Resource, RoomDocument


class DocumentWorkflowTest(unittest.TestCase):
    setUp = fixtures.MessagingTest.setUp
    tearDown = fixtures.MessagingTest.tearDown
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings

    def create(self):
        result = self.write(self.base+'/documents', {'title':'Project report','topic':'Team research','template':'report'})
        self.assertEqual(result.status_code, 201, result.json)
        return result.json, self.base+'/documents/'+str(result.json['id'])

    def test_word_export_preserves_structure_and_is_private(self):
        doc, path = self.create()
        row = db.session.get(RoomDocument, doc['id'])
        row.blocks = [{'id':b['id'],'kind':kind,'text':text,'version':1} for b,(kind,text) in zip(row.blocks, [
            ('heading','Findings'),('paragraph','Research & evidence <not HTML>\nSecond line'),
            ('list','One\nTwo'),('table','Topic | Result\nUI | Improved'),('link','https://createcompose.com')])]
        db.session.commit()
        response = self.client.get(path+'/export.docx')
        self.assertEqual(response.status_code, 200)
        self.assertIn('.docx', response.headers['Content-Disposition'])
        self.assertIn('no-store', response.headers['Cache-Control'])
        document = Document(io.BytesIO(response.data))
        self.assertEqual(document.paragraphs[0].text, 'Project report')
        self.assertTrue(any(p.text=='Findings' and p.style.name=='Heading 1' for p in document.paragraphs))
        self.assertTrue(any('Research & evidence <not HTML>' in p.text for p in document.paragraphs))
        self.assertEqual(document.tables[0].cell(1,1).text, 'Improved')
        with ZipFile(io.BytesIO(response.data)) as archive:
            self.assertIn('https://createcompose.com', archive.read('word/_rels/document.xml.rels').decode())
        self.sign_in(3)
        self.assertEqual(self.client.get(path+'/export.docx').status_code, 404)
        self.sign_in(None)
        self.assertEqual(self.client.get(path+'/export.docx').status_code, 401)

    def test_word_export_preserves_structured_table_cell_whitespace(self):
        doc, path = self.create()
        row = db.session.get(RoomDocument, doc['id'])
        table = {'type':'compose-table','version':1,
                 'rows':[['First heading', 'Second heading'],
                         ['trailing space ', ' leading space'],
                         ['two  spaces', 'value | with separator']]}
        row.blocks = [{'id':row.blocks[0]['id'],'kind':'table',
                       'text':json.dumps(table,separators=(',',':')),'version':1}]
        db.session.commit()
        response = self.client.get(path+'/export.docx')
        self.assertEqual(response.status_code, 200)
        exported = Document(io.BytesIO(response.data)).tables[0]
        self.assertEqual(exported.cell(1,0).text, 'trailing space ')
        self.assertEqual(exported.cell(1,1).text, ' leading space')
        self.assertEqual(exported.cell(2,0).text, 'two  spaces')
        self.assertEqual(exported.cell(2,1).text, 'value | with separator')

    def test_word_export_preserves_font_size_and_color(self):
        doc, path = self.create()
        row = db.session.get(RoomDocument, doc['id'])
        row.blocks = [{'id':row.blocks[0]['id'],'kind':'paragraph','text':'Red plain','version':1,
                       'runs':[{'text':'Red','fontSize':24,'color':'#d32f2f','bold':True},{'text':' plain'}]}]
        db.session.commit()
        response = self.client.get(path+'/export.docx')
        self.assertEqual(response.status_code, 200)
        paragraph = next(p for p in Document(io.BytesIO(response.data)).paragraphs if p.text=='Red plain')
        self.assertEqual(paragraph.runs[0].font.size.pt, 24)
        self.assertEqual(str(paragraph.runs[0].font.color.rgb), 'D32F2F')
        self.assertTrue(paragraph.runs[0].bold)
        self.assertIsNone(paragraph.runs[1].font.size)

    def test_word_export_preserves_highlight(self):
        doc, path = self.create()
        row = db.session.get(RoomDocument, doc['id'])
        row.blocks = [{'id':row.blocks[0]['id'],'kind':'paragraph','text':'Important text','version':1,
                       'runs':[{'text':'Important','highlight':'#ffff00','color':'#2458c7'},{'text':' text'}]}]
        db.session.commit()
        response = self.client.get(path+'/export.docx')
        self.assertEqual(response.status_code, 200)
        paragraph = next(p for p in Document(io.BytesIO(response.data)).paragraphs if p.text=='Important text')
        from docx.enum.text import WD_COLOR_INDEX
        self.assertEqual(paragraph.runs[0].font.highlight_color, WD_COLOR_INDEX.YELLOW)
        self.assertEqual(str(paragraph.runs[0].font.color.rgb), '2458C7')
        self.assertIsNone(paragraph.runs[1].font.highlight_color)

    def test_library_share_is_live_and_retries_do_not_duplicate_it(self):
        doc, path = self.create()
        response = self.write(path+'/library', {})
        self.assertEqual(response.status_code, 201, response.json)
        resource = response.json
        self.assertEqual(resource['source']['kind'], 'document')
        self.assertEqual(resource['source']['id'], doc['id'])
        self.assertIn('view=documents&document='+str(doc['id']), resource['source']['url'])
        self.assertEqual(self.write(path+'/library', {}).json['id'], resource['id'])
        self.assertEqual(len(db.session.scalars(select(Resource).where(Resource.room_id==self.room_id)).all()), 1)
        changed = self.write(path, {'action':'metadata','title':'Updated report','topic':'Team research','revision':doc['revision']}, 'PATCH')
        self.assertEqual(changed.status_code, 200, changed.json)
        self.assertEqual(self.client.get(self.base+'/resources/'+str(resource['id'])).json['source']['title'], 'Updated report')
        self.sign_in(3)
        self.assertEqual(self.write(path+'/library', {}).status_code, 404)

    def test_library_share_respects_folder_scope_approval_and_archiving(self):
        _, path = self.create()
        self.assertEqual(self.write(path+'/library', {'folderId':True}).status_code, 400)
        self.assertEqual(self.write(path+'/library', {'folderId':999999}).status_code, 400)
        self.settings(requireUploadApproval=True)
        self.sign_in(2)
        response = self.write(path+'/library', {})
        self.assertEqual(response.status_code, 201, response.json)
        self.assertEqual(response.json['status'], 'pending')
        self.sign_in(1)
        self.assertEqual(self.write(self.base+'/administration/archive', {'archived': True, 'reason': 'Document workflow test'}, 'PUT').status_code, 200)
        self.assertEqual(self.write(path+'/library', {}).status_code, 403)
        self.assertEqual(self.client.get(path+'/export.docx').status_code, 200)

    def test_checkpoint_preview_does_not_restore_or_leak_another_document(self):
        doc, path = self.create()
        checkpoint = self.write(path+'/checkpoints', {'name':'Milestone','revision':doc['revision']}).json['checkpoints'][0]
        preview = self.client.get(path+'/checkpoints/'+str(checkpoint['id']))
        self.assertEqual(preview.status_code, 200, preview.json)
        self.assertEqual(preview.json['blocks'], doc['blocks'])
        _, other = self.create()
        self.assertEqual(self.client.get(other+'/checkpoints/'+str(checkpoint['id'])).status_code, 404)
        self.assertEqual(self.client.get(path).json['revision'], doc['revision'])
        self.sign_in(3)
        self.assertEqual(self.client.get(path+'/checkpoints/'+str(checkpoint['id'])).status_code, 404)


    def test_a_rejected_library_entry_can_be_shared_again_for_review(self):
        _, path = self.create()
        first = self.write(path+'/library', {}).json
        row = db.session.get(Resource, first['id'])
        row.status = 'rejected'
        db.session.commit()
        second = self.write(path+'/library', {})
        self.assertEqual(second.status_code, 201, second.json)
        self.assertNotEqual(second.json['id'], first['id'])
        self.assertEqual(second.json['status'], 'published')

    def test_word_export_sanitizes_filename_controls_and_keeps_document_text(self):
        doc, path = self.create()
        row = db.session.get(RoomDocument, doc['id'])
        row.title = 'Report\nDraft'
        row.blocks[0]['text'] = 'Text'
        db.session.commit()
        response = self.client.get(path+'/export.docx')
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('\n', response.headers['Content-Disposition'])
        self.assertEqual(Document(io.BytesIO(response.data)).paragraphs[0].text, 'Report\nDraft')
