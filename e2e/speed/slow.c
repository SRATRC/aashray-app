// slow PID RUN STOP: lets a program run for RUN microseconds, then holds it for STOP, over and over. That is how a fast Mac plays a
// cheap phone. The same file works on the Mac (for the iPhone simulator) and on the Android phone.
#include <signal.h>
#include <stdlib.h>
#include <time.h>
#include <unistd.h>

static pid_t pid;
static void bye(int s) { kill(pid, SIGCONT); _exit(0); }

#ifdef __APPLE__
#include <mach/mach.h>
#include <mach/mach_time.h>
#include <mach/thread_policy.h>
#include <pthread.h>
static mach_timebase_info_data_t tb;
static uint64_t at;
static uint64_t ticks(long us) { return us * 1000ull * tb.denom / tb.numer; }
static void begin(long run, long stop) {
  mach_timebase_info(&tb);
  struct thread_time_constraint_policy often = {ticks(run + stop), ticks(50), ticks(200), 1}; // wake up on time, also on a busy Mac
  thread_policy_set(pthread_mach_thread_np(pthread_self()), THREAD_TIME_CONSTRAINT_POLICY, (thread_policy_t)&often, THREAD_TIME_CONSTRAINT_POLICY_COUNT);
  at = mach_absolute_time();
}
static void after(long us) { mach_wait_until(at += ticks(us)); }
#else
static struct timespec at;
static void begin(long run, long stop) { clock_gettime(CLOCK_MONOTONIC, &at); }
static void after(long us) {
  for (at.tv_nsec += us * 1000; at.tv_nsec >= 1000000000; at.tv_nsec -= 1000000000) at.tv_sec++;
  clock_nanosleep(CLOCK_MONOTONIC, TIMER_ABSTIME, &at, 0);
}
#endif

int main(int n, char **v) {
  pid = atoi(v[1]);
  long run = atol(v[2]), stop = atol(v[3]);
  signal(SIGTERM, bye);
  signal(SIGINT, bye);
  signal(SIGHUP, bye);
  signal(SIGPIPE, bye);
  begin(run, stop);
  for (;;) {
    if (getppid() == 1) bye(0); // the checks are gone: never leave a program held
    after(run);
    if (kill(pid, SIGSTOP)) return 0;
    after(stop);
    kill(pid, SIGCONT);
  }
}
