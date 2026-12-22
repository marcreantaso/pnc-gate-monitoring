# PnCGA Campus Gate: Practical Deployment Plan for Entrance and Exit Face Recognition

**Internship Project Documentation — Computer Science**
*System: PnCGA Campus Gate Access and Monitoring (Laravel 11, Vue 3, Python/OpenCV)*

## 1. Abstract

This document presents a practical deployment plan for extending the PnCGA gate monitoring system from a laboratory-verified prototype to a real university entrance/exit gate. The plan is based on measured results from the existing system: a wide office camera (MISD CAMERA 2) produces faces of only 23-40 px, below the system's 80 px minimum for reliable identification, while close-range cameras (at most 2 m) produce faces of 150-260 px that are recognized correctly and consistently. The proposed solution is a dedicated **recognition point** at the gate choke point, where students naturally pause to tap RFID/QR credentials, paired with a fixed close-range camera. Face recognition serves as a guard-facing confirmation layer; RFID/QR remains the authoritative access factor.

## 2. Objectives

1. Identify enrolled students at the gate and display name, program, and department to authorized guards.
2. Never display an incorrect identity — when evidence is insufficient, show `Too far`, `Checking`, or `Unknown`.
3. Support both entrance (verify-in) and exit (log-out) flows.
4. Operate on CPU-limited hardware without freezing live previews.
5. Respect privacy: no frames or biometrics of non-enrolled persons are stored.

## 3. System Architecture

```
+-----------------------------------------------------------------+
|                        GUARD DESK PC                            |
|  +----------------+   +-------------------+   +---------------+  |
|  |  Vue 3 UI      |   |  Laravel API      |   |  MySQL        |  |
|  |  camera tiles  |<->|  (decisions,      |   |  users, faces,|  |
|  |                |   |   auth, audit)    |   |  logs, cameras|  |
|  +-------+--------+   +---------+---------+   +---------------+  |
|          |  HTTPS API + WS     | gallery (secret, loopback)     |
|          |                     v                                |
|          |            +-------------------+                     |
|          +----------->|  gate-vision      | YuNet -> quality -> |
|                       |  (OpenCV service) | SFace -> tracking   |
|                       +---------+---------+ -> 3-of-5 vote      |
+-------------------------------|----------------------------------+
                                | RTSP (wired LAN)
                     +----------+-----------+
                     v                      v
               Entrance camera        Exit camera (optional)
               (fixed, eye-level)     (fixed, eye-level)
```

## 4. Physical Gate Layout (Top View)

```
                         CAMPUS
   <-- exit lane              entrance lane -->
+--------------+        +------------------------+
| EXIT CAMERA  |        |   ENTRANCE CAMERA      |  fixed IP cameras,
| (optional)   |        |   1.5-2.0 m from tap   |  eye-level (~1.6 m)
+------+-------+        +-----------+------------+
       |                            |
  walk out <---+            +-------v--------+
               |  barrier/  |  TAP POINT     | RFID/QR reader
               +-- turnstile|  (pause 2-3 s) | <- students stop here
                            +-------+--------+
                        GUARD DESK (monitor: tiles + labels)
        OUTSIDE  ---------------------------------  INSIDE
```

**Side view — camera geometry:**

```
 camera (1.6 m) -----------------> face at 1.5-2.0 m
      \                              face width in image:
       \  slight downward tilt      ~150-260 px at 1080p  [OK] >= 80 px gate
        \
   shade/hood                        MISD CAMERA 2 (comparison):
   + fill light                      faces at desks = 23-40 px  [TOO SMALL]
```

**Why distance matters (face-width formula):** face pixel width is approximately *focal length x real face width (approx. 0.15 m) / distance*. Halving the distance doubles the pixels — which is why camera placement, not software thresholds, is the deciding factor.

## 5. Recognition Data Flow

```
Student approaches -> taps RFID/QR -> Laravel verifies credential
        |                                    |
        v                                    v
Camera captures face -> YuNet detects -> quality gates pass?
        |                              (>=80px, sharp, frontal, lit)
        v                                    | no
SFace embedding (128-d)                      v
        |                          label: "Too far" / "Checking"
        v
Cosine vs gallery -> top match >=0.45 AND beats runner-up by >=0.08?
        | no -> "Unknown"                    | yes, track votes
        v                                    v
   label: Unknown                  3-of-5 wins -> green label:
                                   Name / Program / Department
                                                   |
                                                   v
                              Guard visually confirms person
                              (face never opens the gate alone)
```

## 6. Hardware and Software Requirements

| Component | Specification | Purpose |
|---|---|---|
| Entrance camera | Fixed IP camera, 1080p+, H.264 RTSP, PoE preferred | Face capture at tap point |
| Exit camera (optional) | Same as above, mirrored | Exit photo-labels if required |
| Gate PC | 4+ core CPU mini-PC, 8 GB RAM | Laravel + vision service with headroom |
| Network | Wired camera VLAN/switch, UPS for PC + switch | Reliability; no Wi-Fi phones in production |
| Guard monitor | Existing desk PC display | Live tiles + labels |
| Lighting | Shade + fill light at tap point | Avoid backlight silhouettes |

Software stack is unchanged from the prototype: Laravel 11 + MySQL, Vue 3, Python/OpenCV (YuNet + SFace). No model replacement is proposed without benchmark evidence.

## 7. Deployment Phases

| Phase | Duration (guide) | Activities | Exit criteria |
|---|---|---|---|
| 1. Site preparation | 1 week | Mount camera at tap point, wire network, set zoom so a standing face measures 120-200px | Test frame meets size target |
| 2. Gate enrollment | 2-3 days | Enroll volunteers **at the gate camera** (1.5-2.5 m, facing camera) | Gallery verified via `/health` |
| 3. Shadow pilot | 1-2 weeks | Recognition runs, labels shown, nothing enforced by face | Wrong-name incidents = 0 observed; timing measured at rush hour |
| 4. Calibration | 3-5 days | `scripts/evaluate.py` on consented captures; set/confirm thresholds from data | FAR/FNIR table published with dataset provenance |
| 5. Go-live | — | Informational confirmation at both lanes; signage; privacy notice | Guard workflow sign-off |

## 8. Testing Plan

- **Unit/integration:** existing suites (Pest, pytest, Vitest) must stay green in CI.
- **Live matrix:** volunteers at 1.5 m / 3 m / 5 m; standing/seated; front / 30 deg / profile; backlit/front-lit; 8+ faces crowd. Pass = correct label for gated faces, never a wrong name.
- **Performance:** process-cycle p50/p95, queue wait, frame-to-label latency, CPU/RAM at 1/3/6/8+ faces and two cameras.

## 9. Security, Privacy, and Limitations

- Recognition is **informational**: Laravel + RFID/QR decide access. No liveness detection exists — a photo can be recognized — so the face must never be the sole factor.
- Names are visible only to identity-permitted roles; all events are audit-logged; frames are never stored.
- Signage and consent handling must be approved by the university Data Privacy Officer before go-live (RA 10173).
- Wide-area cameras (e.g. office overview) are retained for situational awareness only, not identification.

## 10. Expected Outcomes

Reliable (~3-5 s) correct labels for students at the tap point, graceful `Too far`/`Unknown` elsewhere, no wrong names in pilot, and a measured baseline (accuracy + latency at real gate distances) on which future threshold or camera decisions can be evidence-based rather than speculative.
