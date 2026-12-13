# 个人记录清理

从应用同一提交导出本目录的两个单元、cleanup.sh 和 cleanup.sql，连同应用与构建号列入 SHA256SUMS。核对提交和清单摘要，在服务器执行 `sha256sum -c SHA256SUMS`。切换前备份并核实数据库和上传目录，按应用版本运行 Payload 迁移，确认 recent_readers、recent_reads、login_events 和索引已建立。仅适用于现有 notebook-for-new-db 容器。

在已校验的附件目录以 root 运行下列命令。脚本和 SQL 不依赖当前应用目录。

```bash
set -e
install -d -m 0700 /srv/notebook-for-new/shared/activity-cleanup
install -m 0600 cleanup.sql cleanup.sh /srv/notebook-for-new/shared/activity-cleanup/
systemd-analyze verify notebook-activity-cleanup.{service,timer}
install -m 0644 notebook-activity-cleanup.{service,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now notebook-activity-cleanup.timer
systemctl start notebook-activity-cleanup.service
systemctl show notebook-activity-cleanup.service -p Result -p ExecMainStatus
systemctl list-timers notebook-activity-cleanup.timer
```

确认 Result=success、ExecMainStatus=0 且有下一次计划时间后切换。到达 720 小时即停止展示。开机及每个整点在同一事务清理两类过期记录，保留开启设置。失败返回非零，仅记录任务结果。检查容器、数据库和迁移状态，修复后用上述 start 命令重试。

切换失败时恢复旧应用并保留兼容表和定时任务。不要对正式库执行 down。现有备份继续按原保护和轮换规则管理。从备份恢复时，先补齐迁移并成功执行清理，再开放访问。
