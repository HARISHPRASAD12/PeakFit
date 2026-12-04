import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'api.dart';
import 'journal.dart';

final apiProvider = Provider<Dio>((ref) {
  final api = createApiClient();
  ref.onDispose(() => api.close(force: true));
  return api;
});

final healthProvider = FutureProvider.autoDispose<void>((ref) async {
  final cancel = CancelToken();
  ref.onDispose(cancel.cancel);
  await checkApiHealth(ref.watch(apiProvider), cancelToken: cancel);
});

final router = GoRouter(routes: [
  GoRoute(path: '/', builder: (context, state) => const ConnectionScreen()),
]);

void main() => runApp(const ProviderScope(child: PeakFitApp()));

class PeakFitApp extends StatelessWidget {
  const PeakFitApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp.router(
        title: 'PeakFit',
        routerConfig: router,
        theme: ThemeData(
          colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF173D32)),
        ),
        darkTheme: ThemeData(
          colorScheme: ColorScheme.fromSeed(
            seedColor: const Color(0xFF3C9A70),
            brightness: Brightness.dark,
          ),
        ),
      );
}

class ConnectionScreen extends ConsumerWidget {
  const ConnectionScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final health = ref.watch(healthProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('PeakFit')),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Connection status',
                  style: Theme.of(context).textTheme.headlineSmall),
              const SizedBox(height: 16),
              Semantics(
                liveRegion: true,
                child: Text(health.when(
                  skipLoadingOnRefresh: false,
                  data: (_) => 'Connected to the shared PeakFit API.',
                  loading: () => 'Checking the API...',
                  error: (error, stackTrace) =>
                      'The PeakFit API could not be reached.',
                )),
              ),
              const SizedBox(height: 16),
              FilledButton(
                  onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                          builder: (_) =>
                              JournalScreen(api: ref.read(apiProvider)))),
                  child: const Text('Open fitness journal')),
              FilledButton(
                onPressed: health.isLoading
                    ? null
                    : () => ref.invalidate(healthProvider),
                child: const Text('Check connection'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
