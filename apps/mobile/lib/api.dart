import 'package:dio/dio.dart';

const apiOrigin = String.fromEnvironment(
  'PEAKFIT_API_ORIGIN',
  defaultValue: 'http://10.0.2.2:3001',
);

Dio createApiClient({String origin = apiOrigin}) => Dio(BaseOptions(
      baseUrl: origin,
      connectTimeout: const Duration(seconds: 5),
      receiveTimeout: const Duration(seconds: 5),
    ));

Future<void> checkApiHealth(Dio api, {CancelToken? cancelToken}) async {
  final response = await api.get<Map<String, dynamic>>(
    '/api/health',
    cancelToken: cancelToken,
  );
  if (response.data?['status'] != 'ok' ||
      response.data?['service'] != 'peakfit-api') {
    throw const FormatException('Invalid health response');
  }
}
