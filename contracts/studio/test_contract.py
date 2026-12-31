from pathlib import Path
import sys
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'api'))
class ContractTest(unittest.TestCase):
    def test_command_limits_and_aliases(self):
        from app.schemas.studio import Command
        from pydantic import ValidationError
        base={'commandId':'ab43118c-53e3-4403-b7e0-59201b625bcc','text':'  帮我讨论  ','expectedRevision':0}
        self.assertEqual(Command.model_validate(base).text,'帮我讨论')
        self.assertIn('commandId',Command.model_validate(base).model_dump(by_alias=True))
        for update in [{'text':' '},{'expectedRevision':-1},{'ownerId':'intruder'},{'commandId':'bad'}]:
            with self.assertRaises(ValidationError): Command.model_validate({**base,**update})
    def test_artifact_provenance_required(self):
        from app.schemas.studio import ArtifactRef
        from pydantic import ValidationError
        with self.assertRaises(ValidationError): ArtifactRef.model_validate({'kind':'prototype','version':1})
    def test_event_payload_validation(self):
        from app.schemas.studio import StudioEvent
        from pydantic import ValidationError
        base={'jobId':'65717d46-3b07-4c99-810d-3da4935da61d','threadId':'cdce21e1-6add-4cf8-bdac-d94b7a04177e','seq':1,'attempt':1,'revision':0,'type':'artifact.ready'}
        with self.assertRaises(ValidationError): StudioEvent.model_validate({**base,'payload':{}})
        StudioEvent.model_validate({**base,'payload':{'artifactId':'b325b139-8547-463e-b0b4-7c6d723017f7','kind':'prototype','version':1}})
    def test_shared_fixtures(self):
        import json
        from app.schemas.studio import Command,Receipt,StudioEvent
        from app.schemas.studio.ports import Principal
        f=json.loads(Path(__file__).with_name('fixtures.json').read_text())
        for cls,name in [(Command,'command'),(Receipt,'receipt'),(StudioEvent,'event')]:cls.model_validate(f[name])
        for row in f['principals']:Principal.model_validate(row)
    def test_plan_rejects_repeated_side_effect(self):
        from pydantic import ValidationError
        from app.schemas.studio.ports import Plan
        with self.assertRaises(ValidationError):Plan(intent='create',scope='visual',reason='x',steps=['prototype','prototype'])
if __name__=='__main__': unittest.main()
