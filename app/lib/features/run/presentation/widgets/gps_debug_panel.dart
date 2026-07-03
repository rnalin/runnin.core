import 'package:flutter/foundation.dart' show ValueNotifier, kDebugMode;
import 'package:flutter/material.dart';

/// Snapshot in-memory de counters de GPS pra debug em campo.
///
/// Motivação: o bug "GPS trava desde o início da corrida" era invisível sem
/// rodar corrida real + adb logcat filtrado. Este painel materializa em UI
/// os mesmos sinais que já eram `print()` no [_onGpsUpdate], permitindo ao
/// user (ou tester) confirmar em tempo real se:
///   - o stream está entregando fixes (positionsReceived crescendo)
///   - o filtro de accuracy está descartando tudo (droppedByAccuracy > 0)
///   - o seed venenoso ficou travado (pointsInState==1 por muito tempo,
///     firstPointAccuracy alta)
///
/// Zerado no [reset] chamado por [RunBloc._onStart]. Só habilita atualizações
/// em kDebugMode ou quando [enableInRelease] for setado (staging/TF builds).
class GpsDebugStats {
  GpsDebugStats._();
  static final GpsDebugStats instance = GpsDebugStats._();

  /// Ativar em release builds pra TF/staging. kDebugMode já habilita por si.
  static bool enableInRelease = false;

  bool get _active => kDebugMode || enableInRelease;

  final ValueNotifier<GpsDebugSnapshot> snapshot =
      ValueNotifier(const GpsDebugSnapshot());

  int _received = 0;
  int _accepted = 0;
  int _droppedByAccuracy = 0;
  int _droppedByDrift = 0;
  int _droppedByStepIdle = 0;
  int _droppedByCumulativePace = 0;
  int _seedReplacements = 0;
  double _lastAccuracy = 0;
  double _lastSpeed = 0;
  int _pointsInState = 0;
  double _firstPointAccuracy = 0;
  bool _inWarmup = false;
  int _startedAtMs = 0;
  // Fix TF 84 — telemetria do watchdog de silêncio:
  //   silentWatchdogFires: vezes que o watchdog forçou resubscribe do stream
  //   warmupExtensions: 1 se watchdog estendeu o warm-up (+30s), 0 senão
  int _silentWatchdogFires = 0;
  int _warmupExtensions = 0;

  void reset() {
    if (!_active) return;
    _received = 0;
    _accepted = 0;
    _droppedByAccuracy = 0;
    _droppedByDrift = 0;
    _droppedByStepIdle = 0;
    _droppedByCumulativePace = 0;
    _seedReplacements = 0;
    _lastAccuracy = 0;
    _lastSpeed = 0;
    _pointsInState = 0;
    _firstPointAccuracy = 0;
    _inWarmup = false;
    _silentWatchdogFires = 0;
    _warmupExtensions = 0;
    _startedAtMs = DateTime.now().millisecondsSinceEpoch;
    _emit();
  }

  void onSilentWatchdogFired() {
    if (!_active) return;
    _silentWatchdogFires++;
    _emit();
  }

  void onWarmupExtended() {
    if (!_active) return;
    _warmupExtensions++;
    _emit();
  }

  void onReceived({required double accuracy, required double speed}) {
    if (!_active) return;
    _received++;
    _lastAccuracy = accuracy;
    _lastSpeed = speed;
    _emit();
  }

  void onAccepted({required int pointsCount, required double firstPointAccuracy}) {
    if (!_active) return;
    _accepted++;
    _pointsInState = pointsCount;
    _firstPointAccuracy = firstPointAccuracy;
    _emit();
  }

  void onSeedReplaced() {
    if (!_active) return;
    _seedReplacements++;
    _emit();
  }

  void onDroppedByAccuracy() {
    if (!_active) return;
    _droppedByAccuracy++;
    _emit();
  }

  void onDroppedByDrift() {
    if (!_active) return;
    _droppedByDrift++;
    _emit();
  }

  void onDroppedByStepIdle() {
    if (!_active) return;
    _droppedByStepIdle++;
    _emit();
  }

  void onDroppedByCumulativePace() {
    if (!_active) return;
    _droppedByCumulativePace++;
    _emit();
  }

  void setWarmup(bool inWarmup) {
    if (!_active) return;
    if (_inWarmup == inWarmup) return;
    _inWarmup = inWarmup;
    _emit();
  }

  void _emit() {
    snapshot.value = GpsDebugSnapshot(
      received: _received,
      accepted: _accepted,
      droppedByAccuracy: _droppedByAccuracy,
      droppedByDrift: _droppedByDrift,
      droppedByStepIdle: _droppedByStepIdle,
      droppedByCumulativePace: _droppedByCumulativePace,
      seedReplacements: _seedReplacements,
      lastAccuracy: _lastAccuracy,
      lastSpeed: _lastSpeed,
      pointsInState: _pointsInState,
      firstPointAccuracy: _firstPointAccuracy,
      inWarmup: _inWarmup,
      silentWatchdogFires: _silentWatchdogFires,
      warmupExtensions: _warmupExtensions,
      elapsedMs: DateTime.now().millisecondsSinceEpoch - _startedAtMs,
    );
  }
}

class GpsDebugSnapshot {
  const GpsDebugSnapshot({
    this.received = 0,
    this.accepted = 0,
    this.droppedByAccuracy = 0,
    this.droppedByDrift = 0,
    this.droppedByStepIdle = 0,
    this.droppedByCumulativePace = 0,
    this.seedReplacements = 0,
    this.lastAccuracy = 0,
    this.lastSpeed = 0,
    this.pointsInState = 0,
    this.firstPointAccuracy = 0,
    this.inWarmup = false,
    this.silentWatchdogFires = 0,
    this.warmupExtensions = 0,
    this.elapsedMs = 0,
  });

  final int received;
  final int accepted;
  final int droppedByAccuracy;
  final int droppedByDrift;
  final int droppedByStepIdle;
  final int droppedByCumulativePace;
  final int seedReplacements;
  final double lastAccuracy;
  final double lastSpeed;
  final int pointsInState;
  final double firstPointAccuracy;
  final bool inWarmup;
  final int silentWatchdogFires;
  final int warmupExtensions;
  final int elapsedMs;

  int get droppedTotal =>
      droppedByAccuracy +
      droppedByDrift +
      droppedByStepIdle +
      droppedByCumulativePace;
}

/// Overlay compacto que renderiza o snapshot em cima da corrida. Long-press
/// no header pra minimizar/expandir. Só monta em debug/staging.
class GpsDebugPanel extends StatefulWidget {
  const GpsDebugPanel({super.key});

  @override
  State<GpsDebugPanel> createState() => _GpsDebugPanelState();
}

class _GpsDebugPanelState extends State<GpsDebugPanel> {
  bool _expanded = true;

  @override
  Widget build(BuildContext context) {
    if (!kDebugMode && !GpsDebugStats.enableInRelease) {
      return const SizedBox.shrink();
    }
    return Positioned(
      top: MediaQuery.of(context).padding.top + 8,
      right: 8,
      child: ValueListenableBuilder<GpsDebugSnapshot>(
        valueListenable: GpsDebugStats.instance.snapshot,
        builder: (context, snap, _) {
          return Material(
            color: Colors.transparent,
            child: GestureDetector(
              onTap: () => setState(() => _expanded = !_expanded),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.72),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(
                    color: snap.pointsInState <= 1 && snap.received > 5
                        ? Colors.red.withValues(alpha: 0.7)
                        : Colors.white.withValues(alpha: 0.2),
                  ),
                ),
                child: DefaultTextStyle(
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 10,
                    fontFamily: 'monospace',
                    height: 1.3,
                  ),
                  child: _expanded
                      ? _buildExpanded(snap)
                      : _buildCollapsed(snap),
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  Widget _buildCollapsed(GpsDebugSnapshot s) {
    return Text('GPS ${s.accepted}/${s.received}  pts=${s.pointsInState}');
  }

  Widget _buildExpanded(GpsDebugSnapshot s) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        const Text('GPS DEBUG', style: TextStyle(fontWeight: FontWeight.bold)),
        Text('received:  ${s.received}'),
        Text('accepted:  ${s.accepted}'),
        Text('dropped:   ${s.droppedTotal}'),
        Text('  accuracy:${s.droppedByAccuracy} drift:${s.droppedByDrift}'),
        Text('  stepIdle:${s.droppedByStepIdle} cumPace:${s.droppedByCumulativePace}'),
        Text('seed→real: ${s.seedReplacements}'),
        Text('pts state: ${s.pointsInState}'),
        Text('pt[0] acc: ${s.firstPointAccuracy.toStringAsFixed(0)}m'),
        Text('last acc:  ${s.lastAccuracy.toStringAsFixed(0)}m'),
        Text('last speed:${s.lastSpeed.toStringAsFixed(1)} m/s'),
        Text('warmup:    ${s.inWarmup ? "YES" : "no"}'
            '${s.warmupExtensions > 0 ? " (+30s)" : ""}'),
        Text('wd fires:  ${s.silentWatchdogFires}'),
        Text('elapsed:   ${(s.elapsedMs / 1000).toStringAsFixed(0)}s'),
      ],
    );
  }
}
