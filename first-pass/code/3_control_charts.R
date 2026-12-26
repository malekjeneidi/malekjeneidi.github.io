# Control charts: when did the process move, and which sensors moved first?
#
# Rules set before looking at results:
#  Yield    Weekly p chart, exact binomial limits at the usual 3-sigma risk (0.135% each side).
#           One change point is searched for in unit order and tested by shuffling the units 4,000 times.
#           If p < 0.01 the chart gets a new centre line there, and each side is searched once more.
#  Sensors  Baseline: units 1 to 400, the same units that first train the models in 2_models.py.
#           Neighbouring units are alike, so single readings are not charted. Each point is the median of
#           25 units in a row, and limits use the spread between those medians, not the moving range.
#           Limits are widened so that all sensors and all later points together carry a 5% chance of one
#           false alarm (Bonferroni, t distribution). A sensor has "moved" when two points in a row are
#           outside on the same side. The first of the two dates the move.
#  Failures Do failing units read differently? Rank test for each sensor, first ignoring time, then only
#           comparing units from the same 100 tested in a row. False discovery rate held to 10%.
suppressPackageStartupMessages(library(DBI))
a <- sub("--file=", "", grep("--file=", commandArgs(), value = TRUE)); here <- dirname(normalizePath(a))
out <- file.path(here, "..", "data")
db <- dbConnect(RSQLite::SQLite(), file.path(here, "work", "first_pass.db"))
u <- dbGetQuery(db, "SELECT unit_id, tested_at, date(tested_at,'weekday 0','-6 days') AS week_start, failed FROM units ORDER BY unit_id")
r <- dbGetQuery(db, "SELECT r.unit_id, r.sensor_id, r.value FROM readings r JOIN sensor_quality q USING (sensor_id) WHERE q.status = 'usable'")
ids <- sort(unique(r$sensor_id)); n <- nrow(u)
x <- matrix(NA_real_, n, length(ids)); x[cbind(r$unit_id, match(r$sensor_id, ids))] <- r$value
save_csv <- function(d, f) write.csv(d, file.path(out, f), row.names = FALSE, na = "")
set.seed(1)

## Yield -------------------------------------------------------------------------------------------
llr <- function(y) {                       # best single split of a run of passes and fails
  m <- length(y); k <- 30:(m - 30); s <- cumsum(y); a <- s[k]; b <- s[m] - a
  l <- function(f, t) { p <- f / t; ifelse(f == 0 | f == t, 0, f * log(p) + (t - f) * log(1 - p)) }
  g <- 2 * (l(a, k) + l(b, m - k) - l(s[m], m)); c(k[which.max(g)], max(g))
}
split_at <- function(lo, hi) {
  y <- u$failed[lo:hi]; o <- llr(y); p <- (1 + sum(replicate(4000, llr(sample(y))[2]) >= o[2])) / 4001
  data.frame(from = lo, to = hi, new_level_starts = lo + o[1], date = u$tested_at[lo + o[1]],
             fail_before = mean(y[1:o[1]]), fail_after = mean(y[-(1:o[1])]), p = p)
}
cp <- split_at(1, n); cuts <- integer()
if (cp$p < .01) { cuts <- cp$new_level_starts; cp <- rbind(cp, split_at(1, cuts - 1), split_at(cuts, n)); cuts <- sort(cp$new_level_starts[cp$p < .01]) }
save_csv(cp, "yield_changes.csv"); print(cp)
stage <- findInterval(u$unit_id, cuts) + 1
wk <- function(centre_by) {
  d <- aggregate(cbind(units = 1, failures = u$failed), list(week_start = u$week_start), sum)
  d$centre <- tapply(centre_by, u$week_start, mean)
  d$low <- qbinom(.00135, d$units, d$centre) / d$units; d$high <- qbinom(.99865, d$units, d$centre) / d$units
  d$fail_rate <- d$failures / d$units; d$signal <- d$fail_rate > d$high | d$fail_rate < d$low; d
}
one <- wk(rep(mean(u$failed), n)); staged <- wk(ave(u$failed, stage))
z <- (one$fail_rate - one$centre) / sqrt(one$centre * (1 - one$centre) / one$units)
cat("Laney sigma z (1 = weeks vary only by chance):", round(mean(abs(diff(z))) / 1.128, 2), "\n")
save_csv(cbind(one, staged_centre = staged$centre, staged_low = staged$low, staged_high = staged$high, staged_signal = staged$signal), "yield_chart.csv")
print(cbind(one[c(1:3, 7, 5, 6, 8)], staged[c("centre", "low", "high", "signal")]), digits = 2)

## Sensors -----------------------------------------------------------------------------------------
B <- 25; base <- 400 / B; blk <- pmin((seq_len(n) - 1) %/% B + 1, n %/% B); nb <- max(blk)
m <- apply(x, 2, function(v) tapply(v, blk, median, na.rm = TRUE))
mu <- colMeans(m[1:base, ], na.rm = TRUE); s <- apply(m[1:base, ], 2, sd, na.rm = TRUE); nn <- colSums(!is.na(m[1:base, ]))
ok <- nn >= 12 & s > 1e-9 * (abs(mu) + 1e-12) & s > 0
checks <- sum(ok) * (nb - base)
lim <- qt(1 - .05 / checks / 2, nn - 1) * sqrt(1 + 1 / nn)       # in baseline standard deviations
zz <- sweep(sweep(m, 2, mu), 2, s, "/"); zz[, !ok] <- NA
side <- sweep(zz, 2, lim, ">") - sweep(zz, 2, -lim, "<"); side[1:base, ] <- 0; side[is.na(side)] <- 0
pair <- side[-nb, ] != 0 & side[-nb, ] == side[-1, ]
first <- apply(pair, 2, function(v) if (any(v)) which(v)[1] else NA)
start <- u$unit_id[match(seq_len(nb), blk)]
raw3 <- sapply(which(ok), function(j) { b <- x[1:400, j]; abs(x[401:n, j] - mean(b, na.rm = TRUE)) > 3 * sd(b, na.rm = TRUE) }); raw3[is.na(raw3)] <- FALSE
ac <- apply(x[1:400, ok], 2, function(v) { v <- pmin(pmax(v, quantile(v, .01, na.rm = TRUE)), quantile(v, .99, na.rm = TRUE)); suppressWarnings(cor(v[-1], v[-400], use = "pair")) })
cat("charted", sum(ok), "| checks", checks, "| median limit (sd)", round(median(lim[ok]), 1), "| moved", sum(!is.na(first)), "\n")
cat("ordinary 3-sigma charts on single readings: later units setting off at least one alarm", round(mean(rowSums(raw3) > 0), 3), "| median alarms per unit", median(rowSums(raw3)), "\n")
cat("neighbour correlation: median", round(median(ac, na.rm = TRUE), 2), "| share above 0.2", round(mean(ac > .2, na.rm = TRUE), 2), "\n")

## Failures ----------------------------------------------------------------------------------------
rank_test <- function(v, f, g) {           # van Elteren: rank test inside each group, then combined
  t <- va <- 0
  for (h in unique(g)) { i <- g == h & !is.na(v); N <- sum(i); a <- sum(f[i]); if (a == 0 || a == N) next
    q <- rank(v[i]); w <- 1 / (N + 1); t <- t + w * (sum(q[f[i] == 1]) - a * (N + 1) / 2); va <- va + w^2 * a * (N - a) / N * var(q) }
  if (va == 0) NA else t / sqrt(va)
}
g100 <- pmin((seq_len(n) - 1) %/% 100, 14)
z1 <- apply(x, 2, rank_test, u$failed, rep(1, n)); z2 <- apply(x, 2, rank_test, u$failed, g100)
q1 <- p.adjust(2 * pnorm(-abs(z1)), "BH"); q2 <- p.adjust(2 * pnorm(-abs(z2)), "BH")
cat("sensors reading differently for failures: ignoring time", sum(q1 < .1, na.rm = TRUE), "| same 100 units", sum(q2 < .1, na.rm = TRUE), "| both", sum(q1 < .1 & q2 < .1, na.rm = TRUE), "\n")

late <- (nb - 9):nb
res <- data.frame(sensor_id = ids, charted = ok, limit_sd = round(lim, 2), moved = !is.na(first), moved_at_unit = start[first], moved_on = substr(u$tested_at[start[first]], 1, 10),
  direction = ifelse(is.na(first), NA, ifelse(side[cbind(ifelse(is.na(first), 1, first), seq_along(ids))] > 0, "up", "down")), biggest_sd = round(apply(abs(zz[-(1:base), ]), 2, max, na.rm = TRUE), 1),
  still_out_at_end = colMeans(side[late, ] != 0) >= .5, z_ignoring_time = round(z1, 2), q_ignoring_time = signif(q1, 3), z_same_period = round(z2, 2), q_same_period = signif(q2, 3))
res$biggest_sd[!ok] <- NA
save_csv(res, "sensor_moves.csv")
points <- data.frame(point = seq_len(nb), first_unit = start, date = u$tested_at[start], failures = tapply(u$failed, blk, sum), units = as.vector(table(blk)), sensors_out = rowSums(side != 0), newly_moved = tabulate(first, nb))
save_csv(points, "sensor_points.csv"); print(points, row.names = FALSE)
mv <- which(res$moved); d <- as.data.frame(as.table(round(zz[, ok], 3))); names(d) <- c("point", "sensor_id", "sd_from_baseline"); d$point <- as.integer(d$point); d$sensor_id <- ids[ok][as.integer(d$sensor_id)]
save_csv(d, "sensor_chart_points.csv")
print(head(res[order(res$moved_at_unit), ], 25), row.names = FALSE); print(head(res[order(res$q_same_period), ], 8), row.names = FALSE)
dbDisconnect(db)
