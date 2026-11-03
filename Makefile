# System-level setup for the helper bot on the production server: the systemd unit and the sudo rule
# scripts/deploy.sh needs. Independent of the SupportMail stack (own user, own unit); only MongoDB
# is shared.
#
# Everything except `help`, `status` and `logs` needs root. Run from the checkout:
#   cd /home/helper/bot && sudo make <target>
#
# First-time cutover from pm2:  sudo make install && sudo make migrate

SERVICE_USER ?= helper
SERVICE_HOME ?= /home/$(SERVICE_USER)
APP_DIR      ?= $(SERVICE_HOME)/bot

# bun path baked into the unit. Empty = looked up in the service user's interactive login shell at
# install time (finds ~/.bun/bin). Override if that fails:  sudo make install BUN=/path/to/bun
BUN ?=

SYSTEMDDIR  ?= /etc/systemd/system
LIBEXEC_DIR ?= /usr/local/libexec/sm-helper
SUDOERS     ?= /etc/sudoers.d/sm-helper

UNIT := sm-helper.service

.DEFAULT_GOAL := help
.PHONY: help install migrate status logs uninstall check-root check-mongod

help:
	@echo "sudo make install    Install/update the systemd unit, wait script and sudo rule (does not restart)"
	@echo "sudo make migrate    One-time cutover: sm-helper out of pm2, start the unit"
	@echo "make status          Status of mongod and the helper unit"
	@echo "make logs            Follow the helper's logs"
	@echo "sudo make uninstall  Remove the unit, wait script and sudo rule"

check-root:
	@[ "$$(id -u)" -eq 0 ] || { echo "Run as root: sudo make $(MAKECMDGOALS)" >&2; exit 1; }

check-mongod:
	@systemctl cat mongod.service >/dev/null 2>&1 || { \
		echo "mongod.service not found. The unit expects MongoDB installed as the 'mongod' systemd service." >&2; \
		exit 1; }

## Render the unit template and install it together with the wait script and the sudo rule.
install: check-root check-mongod
	@set -eu; \
	bun="$(BUN)"; \
	[ -n "$$bun" ] || bun="$$(runuser -u $(SERVICE_USER) -- bash -lic 'command -v bun' 2>/dev/null | tail -n1)"; \
	case "$$bun" in \
		/*[!A-Za-z0-9/._-]*|[!/]*) \
			echo "Refusing bun path '$$bun': must be an absolute path of [A-Za-z0-9/._-] only (it is written into a root-installed unit)." >&2; \
			exit 1;; \
	esac; \
	if [ ! -x "$$bun" ]; then \
		echo "Could not find bun for $(SERVICE_USER). Pass it explicitly, e.g. sudo make install BUN=/path/to/bun" >&2; \
		exit 1; \
	fi; \
	echo "bun: $$bun"; \
	install -Dm755 deploy/wait-for-mongo.sh $(LIBEXEC_DIR)/wait-for-mongo.sh; \
	sed -e "s|@SERVICE_USER@|$(SERVICE_USER)|g" \
		-e "s|@APP_DIR@|$(APP_DIR)|g" \
		-e "s|@LIBEXEC_DIR@|$(LIBEXEC_DIR)|g" \
		-e "s|@BUN@|$$bun|g" \
		deploy/systemd/$(UNIT) > $(SYSTEMDDIR)/$(UNIT); \
	chmod 644 $(SYSTEMDDIR)/$(UNIT); \
	tmp="$$(mktemp)"; \
	sed "s|@SERVICE_USER@|$(SERVICE_USER)|g" deploy/sudoers-sm-helper > "$$tmp"; \
	if ! visudo -cqf "$$tmp"; then rm -f "$$tmp"; echo "sudoers rule failed visudo check, not installed." >&2; exit 1; fi; \
	install -m440 -o root -g root "$$tmp" $(SUDOERS); \
	rm -f "$$tmp"; \
	systemctl daemon-reload; \
	systemctl enable $(UNIT); \
	echo "Installed. A running unit keeps the old definition until restarted: sudo systemctl restart $(UNIT)"

## One-time cutover. pm2 must be gone before the unit starts, or two helper processes would log in.
migrate: check-root check-mongod
	@set -eu; \
	[ -f $(SYSTEMDDIR)/$(UNIT) ] || { echo "Run 'sudo make install' first." >&2; exit 1; }; \
	echo "==> Removing sm-helper from pm2"; \
	if ! runuser -u $(SERVICE_USER) -- bash -lic 'command -v pm2' >/dev/null 2>&1 && pgrep -u $(SERVICE_USER) -f 'PM2 .*God Daemon' >/dev/null; then \
		echo "The pm2 daemon is running, but 'pm2' is not on $(SERVICE_USER)'s PATH." >&2; \
		echo "As $(SERVICE_USER): bun add -g pm2, then re-run 'sudo make migrate'." >&2; \
		exit 1; \
	fi; \
	if runuser -u $(SERVICE_USER) -- bash -lic 'command -v pm2 >/dev/null || exit 0; pm2 delete sm-helper || true; pm2 save --force; if [ "$$(pm2 jlist)" = "[]" ]; then pm2 kill; else echo "pm2 still runs other apps, left running:"; pm2 ls; exit 3; fi'; then \
		if [ -f $(SYSTEMDDIR)/pm2-$(SERVICE_USER).service ]; then \
			systemctl disable --now pm2-$(SERVICE_USER).service || true; \
			rm -f $(SYSTEMDDIR)/pm2-$(SERVICE_USER).service; \
			systemctl daemon-reload; \
		fi; \
	else \
		echo "pm2 and pm2-$(SERVICE_USER).service kept, because other apps are still in pm2." >&2; \
	fi; \
	echo "==> Starting $(UNIT)"; \
	systemctl start $(UNIT)
# Separate line on purpose: make runs any line containing $(MAKE) even under `make -n`.
	@$(MAKE) --no-print-directory status

status:
	@systemctl status --no-pager --lines=0 mongod.service $(UNIT) || true

logs:
	journalctl -f -u sm-helper

uninstall: check-root
	-systemctl disable --now $(UNIT)
	rm -f $(SYSTEMDDIR)/$(UNIT)
	rm -f $(SUDOERS)
	rm -rf $(LIBEXEC_DIR)
	systemctl daemon-reload
	@echo "Removed the sm-helper unit, wait script and sudo rule."
