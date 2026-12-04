import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:peakfit/main.dart';

void main() {
  testWidgets('shows a successful shared API connection', (tester) async {
    await tester.pumpWidget(ProviderScope(
      overrides: [healthProvider.overrideWith((ref) async {})],
      child: const PeakFitApp(),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Connected to the shared PeakFit API.'), findsOneWidget);
    expect(find.text('Check connection'), findsOneWidget);
  });
}
