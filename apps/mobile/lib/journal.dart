import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

class JournalScreen extends StatefulWidget {
  const JournalScreen({super.key, required this.api});
  final Dio api;

  @override
  State<JournalScreen> createState() => _JournalScreenState();
}

class _JournalScreenState extends State<JournalScreen> {
  final email = TextEditingController();
  final password = TextEditingController();
  final name = TextEditingController();
  final amount = TextEditingController();
  final label = TextEditingController();
  String? cookie;
  String kind = 'water';
  String message = '';
  bool register = false;
  bool busy = false;
  List<dynamic> entries = [];
  final titles = const {
    'water': 'Water (ml)',
    'weight': 'Weight (kg)',
    'workout': 'Workout (minutes)'
  };

  @override
  void dispose() {
    for (final controller in [email, password, name, amount, label]) {
      controller.dispose();
    }
    super.dispose();
  }

  Options get options =>
      Options(headers: {'Cookie': cookie}, contentType: 'application/json');

  Future<void> load() async {
    final date = DateTime.now()
        .toUtc()
        .add(const Duration(hours: 5, minutes: 30))
        .toIso8601String()
        .substring(0, 10);
    final response = await widget.api.get<List<dynamic>>('/api/journal',
        queryParameters: {'date': date}, options: options);
    if (mounted) setState(() => entries = response.data ?? []);
  }

  Future<void> run(Future<void> Function() action) async {
    setState(() {
      busy = true;
      message = '';
    });
    try {
      await action();
    } on DioException catch (e) {
      if (!mounted) return;
      final data = e.response?.data;
      setState(() {
        if (e.response?.statusCode == 401) {
          cookie = null;
          entries = [];
        }
        final detail = data is Map ? data['error'] : null;
        message = detail is Map
            ? detail['message'].toString()
            : 'Unable to reach PeakFit.';
      });
    } catch (_) {
      if (mounted) setState(() => message = 'Unable to complete the request.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> signIn() async {
    final route = register ? 'register' : 'login';
    final response = await widget.api.post('/api/auth/$route', data: {
      'email': email.text,
      'password': password.text,
      'name': name.text
    });
    final token = response.headers['set-cookie']?.first.split(';').first;
    if (token == null) throw const FormatException('Missing session cookie');
    if (!mounted) return;
    setState(() {
      cookie = token;
      password.clear();
    });
    await load();
  }

  Future<void> save() async {
    final value = double.tryParse(amount.text);
    if (value == null || !value.isFinite) {
      setState(() => message = 'Enter a valid number.');
      return;
    }
    await widget.api.post('/api/journal',
        data: {'kind': kind, 'value': value, 'label': label.text},
        options: options);
    if (!mounted) return;
    amount.clear();
    label.clear();
    await load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Daily journal')),
      body: SafeArea(
          child: ListView(padding: const EdgeInsets.all(24), children: [
        if (cookie == null) ...[
          if (register)
            TextField(
                controller: name,
                decoration: const InputDecoration(labelText: 'Name')),
          TextField(
              controller: email,
              keyboardType: TextInputType.emailAddress,
              decoration: const InputDecoration(labelText: 'Email')),
          TextField(
              controller: password,
              obscureText: true,
              decoration: InputDecoration(
                  labelText: register
                      ? 'Password (10 characters minimum)'
                      : 'Password')),
          const SizedBox(height: 16),
          FilledButton(
              onPressed: busy ? null : () => run(signIn),
              child: Text(register ? 'Create account' : 'Sign in')),
          TextButton(
              onPressed: busy
                  ? null
                  : () => setState(() {
                        register = !register;
                        message = '';
                      }),
              child: Text(register ? 'Sign in instead' : 'Create an account')),
        ] else ...[
          Text('Log an entry',
              style: Theme.of(context).textTheme.headlineSmall),
          DropdownButton<String>(
              value: kind,
              items: titles.entries
                  .map((item) => DropdownMenuItem(
                      value: item.key, child: Text(item.value)))
                  .toList(),
              onChanged: busy
                  ? null
                  : (v) => setState(() {
                        kind = v!;
                        amount.clear();
                      })),
          if (kind == 'workout')
            TextField(
                controller: label,
                decoration: const InputDecoration(labelText: 'Workout name')),
          TextField(
              controller: amount,
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
              decoration: InputDecoration(labelText: titles[kind])),
          const SizedBox(height: 12),
          FilledButton(
              onPressed: busy ? null : () => run(save),
              child: const Text('Save entry')),
          const SizedBox(height: 24),
          Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            const Text('Today’s entries (IST)'),
            IconButton(
                tooltip: 'Refresh',
                onPressed: busy ? null : () => run(load),
                icon: const Icon(Icons.refresh))
          ]),
          if (entries.isEmpty) const Text('No entries today.'),
          for (final row in entries)
            ListTile(
                title: Text(row['label'] ?? titles[row['kind']] ?? 'Meal'),
                trailing: Text("${row['value']} ${const {
                  'water': 'ml',
                  'weight': 'kg',
                  'workout': 'min',
                  'meal': 'kcal'
                }[row['kind']]}")),
          TextButton(
              onPressed: busy
                  ? null
                  : () => run(() async {
                        await widget.api.post('/api/auth/logout',
                            data: {}, options: options);
                        if (mounted) {
                          setState(() {
                            cookie = null;
                            entries = [];
                          });
                        }
                      }),
              child: const Text('Sign out')),
        ],
        if (busy) const LinearProgressIndicator(),
        if (message.isNotEmpty) Text(message),
      ])),
    );
  }
}
