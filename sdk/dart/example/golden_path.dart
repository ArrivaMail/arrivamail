// Golden path, end to end: provision (no credential) -> the
// pre-created inbox -> simulate a code mail -> wait_for_code.
// Run against a deployment:  dart run example/golden_path.dart
import 'package:arrivamail/arrivamail.dart';

Future<void> main() async {
  final provisioned = await ArrivaMail().provisionSandbox();
  final am = ArrivaMail(apiKey: provisioned['api_key'] as String);
  final inbox = provisioned['inbox'] as Map<String, dynamic>;
  print('inbox: ${inbox['address']}');
  await am.simulate(inbox['id'] as String);
  final result = await am.waitForCode(inbox['id'] as String);
  print('status: ${result['status']}  code: ${result['code']}');
}
