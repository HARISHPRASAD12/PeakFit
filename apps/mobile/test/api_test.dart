import 'package:flutter_test/flutter_test.dart';
import 'package:peakfit/api.dart';

const liveApiOrigin = String.fromEnvironment('PEAKFIT_LIVE_API_ORIGIN');

void main() {
  test('Dio completes a real PeakFit HTTP request', () async {
    final api = createApiClient(origin: liveApiOrigin);
    addTearDown(() => api.close(force: true));
    await checkApiHealth(api);
  }, skip: liveApiOrigin.isEmpty);
}
