# Firestore Security Specification

## 1. Data Invariants
- A `PlayerProfile` at `/players/{playerId}` can only be read, created, or updated by the verified user whose `request.auth.uid == playerId`.
- `uid` in `PlayerProfile` must equal `request.auth.uid`, and `createdAt` is immutable and must equal `request.time` on creation.
- `MatchRecord` at `/players/{playerId}/matches/{matchId}` requires the parent `/players/{playerId}` document to exist (`Master Gate`), must have `ownerId == request.auth.uid`, and is append-only (updates/deletes blocked).
- `LeaderboardEntry` at `/leaderboard/{playerId}` contains zero PII (no email/phone), allows signed-in reads, and only allows writes where `playerId == request.auth.uid` and `uid == request.auth.uid`.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/players/userA`.
2. UserB attempting to read `/players/userA`.
3. UserA creating `/players/userA` with `uid: "userB"` (Identity Spoofing).
4. UserA creating `/players/userA` with extra ghost field `isAdmin: true` (Shadow Field).
5. UserA creating `/players/userA` with negative `coins: -500` or `diamonds: -10`.
6. UserA creating `/players/userA` with client-forged `createdAt` != `request.time`.
7. UserA updating `/players/userA` trying to change `createdAt` or `uid`.
8. UserA updating `/players/userA` with `displayName` exceeding 60 chars.
9. UserA creating `/players/userA/matches/m1` when parent `/players/userA` does not exist.
10. UserB listing `/players/userA/matches`.
11. UserA creating `/leaderboard/userB` with `uid: "userB"`.
12. UserA creating `/players/invalid$id` (Path Variable Poisoning).
