# If someone had been watching live, how soon would a chart have noticed the change?
#
# Rules set before looking at results:
#  Chart     Bernoulli CUSUM, updated after every unit. Two run together: one looks for the failure rate
#            halving, one for it doubling.
#  Baseline  The failure rate of the first 200 units. Watching starts at unit 201.
#  Limits    Set by simulation so that each chart gives one false alarm every 1,500 units on average
#            (about ten weeks of work) when nothing has changed. 4,000 simulated runs for each setting.
#  Alarm     When a chart signals, note the unit, learn a new baseline from the next 200 units, start again.
#  Speed     Simulated separately: how many units until the alarm, on average, if the rate really halves or doubles.
a <- sub("--file=", "", grep("--file=", commandArgs(), value = TRUE)); data <- file.path(dirname(normalizePath(a)), "..", "data")
u <- read.csv(file.path(data, "units.csv")); y <- u$failed; n <- length(y); set.seed(1)

step <- function(y, p0, p1) ifelse(y == 1, log(p1 / p0), log((1 - p1) / (1 - p0)))
run_length <- function(p, p0, p1, h, runs = 4000, cap = 15000) {      # average units until the alarm
  s <- numeric(runs); len <- rep(cap, runs); on <- rep(TRUE, runs); up <- log(p1 / p0); dn <- log((1 - p1) / (1 - p0))
  for (t in seq_len(cap)) { k <- which(on); if (!length(k)) break
    s[k] <- pmax(0, s[k] + ifelse(runif(length(k)) < p, up, dn)); hit <- k[s[k] >= h]; len[hit] <- t; on[hit] <- FALSE }
  mean(len)
}
limit_for <- function(p0, p1, want = 1500) { lo <- .5; hi <- 8
  for (i in 1:11) { h <- (lo + hi) / 2; if (run_length(p0, p0, p1, h, 1000) < want) lo <- h else hi <- h }; (lo + hi) / 2 }

from <- 1; signals <- NULL; path <- NULL; speed <- NULL
while (from + 200 <= n) {
  p0 <- max(mean(y[from:(from + 199)]), 1 / 200); start <- from + 200
  h <- c(better = limit_for(p0, p0 / 2), worse = limit_for(p0, min(.9, p0 * 2)))
  b <- w <- 0; hit <- NA
  for (i in start:n) {
    b <- max(0, b + step(y[i], p0, p0 / 2)); w <- max(0, w + step(y[i], p0, min(.9, p0 * 2)))
    path <- rbind(path, data.frame(unit = i, better = b / h[1], worse = w / h[2]))
    if (b >= h[1] || w >= h[2]) { hit <- i; break }
  }
  speed <- rbind(speed, data.frame(baseline_from = from, baseline_rate = p0, limit_better = h[1], limit_worse = h[2],
    false_alarm_better = run_length(p0, p0, p0 / 2, h[1]), false_alarm_worse = run_length(p0, p0, p0 * 2, h[2]),
    units_to_see_halving = run_length(p0 / 2, p0, p0 / 2, h[1]), units_to_see_doubling = run_length(p0 * 2, p0, p0 * 2, h[2])))
  if (is.na(hit)) break
  signals <- rbind(signals, data.frame(unit = hit, date = u$tested_at[hit], direction = if (b >= h[1]) "better" else "worse", baseline_rate = p0))
  from <- hit + 1
}
print(signals); print(speed, digits = 3)
path$better <- round(path$better, 4); path$worse <- round(path$worse, 4)
write.csv(path, file.path(data, "live_chart.csv"), row.names = FALSE); write.csv(if (is.null(signals)) data.frame() else signals, file.path(data, "live_signals.csv"), row.names = FALSE)
speed[] <- lapply(speed, signif, 4); write.csv(speed, file.path(data, "live_speed.csv"), row.names = FALSE)
