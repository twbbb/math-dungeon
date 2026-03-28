#!/usr/bin/env python3
"""将 twbbb.cn 域名绑定到服务器 43.139.241.194"""

import json
import os
import sys

from tencentcloud.common import credential
from tencentcloud.common.profile.client_profile import ClientProfile
from tencentcloud.common.profile.http_profile import HttpProfile
from tencentcloud.dnspod.v20210323 import dnspod_client, models

SECRET_ID = os.environ.get("TXY_SECRETID", "")
SECRET_KEY = os.environ.get("TXY_SECRETKEY", "")
DOMAIN = "twbbb.cn"
SERVER_IP = "43.139.241.194"


def get_client():
    cred = credential.Credential(SECRET_ID, SECRET_KEY)
    hp = HttpProfile()
    hp.endpoint = "dnspod.tencentcloudapi.com"
    cp = ClientProfile()
    cp.httpProfile = hp
    return dnspod_client.DnspodClient(cred, "", cp)


def list_records():
    """查询域名现有解析记录"""
    print(f"\n【查询 {DOMAIN} 现有解析记录】")
    client = get_client()
    req = models.DescribeRecordListRequest()
    req.from_json_string(json.dumps({
        "Domain": DOMAIN, "Offset": 0, "Limit": 100
    }))
    try:
        resp = client.DescribeRecordList(req)
        data = json.loads(resp.to_json_string())
        records = data.get("RecordList", [])
        print(f"  共 {len(records)} 条记录:")
        for r in records:
            sub = r["Name"]
            full = f"{sub}.{DOMAIN}" if sub != "@" else DOMAIN
            print(f"  ID={r['RecordId']} | {full} | "
                  f"类型={r['Type']} | 值={r['Value']} | "
                  f"线路={r['Line']} | TTL={r['TTL']} | "
                  f"状态={r['Status']}")
        return records
    except Exception as e:
        if "ResourceNotFound" in str(e):
            print("  暂无解析记录")
            return []
        raise


def add_record(sub_domain, record_type, value, ttl=600):
    """添加解析记录"""
    client = get_client()
    req = models.CreateRecordRequest()
    req.from_json_string(json.dumps({
        "Domain": DOMAIN,
        "SubDomain": sub_domain,
        "RecordType": record_type,
        "RecordLine": "默认",
        "Value": value,
        "TTL": ttl,
    }))
    resp = client.CreateRecord(req)
    data = json.loads(resp.to_json_string())
    rid = data.get("RecordId")
    full = f"{sub_domain}.{DOMAIN}" if sub_domain != "@" else DOMAIN
    print(f"  ✅ 添加成功: {full} -> {value} (ID={rid})")
    return rid


def modify_record(record_id, sub_domain, record_type, value, ttl=600):
    """修改已有解析记录"""
    client = get_client()
    req = models.ModifyRecordRequest()
    req.from_json_string(json.dumps({
        "Domain": DOMAIN,
        "RecordId": record_id,
        "SubDomain": sub_domain,
        "RecordType": record_type,
        "RecordLine": "默认",
        "Value": value,
        "TTL": ttl,
    }))
    client.ModifyRecord(req)
    full = f"{sub_domain}.{DOMAIN}" if sub_domain != "@" else DOMAIN
    print(f"  ✅ 修改成功: {full} -> {value} (ID={record_id})")


def bind_domain():
    """绑定域名到服务器"""
    print("=" * 60)
    print(f"  将 {DOMAIN} 绑定到 {SERVER_IP}")
    print("=" * 60)

    # 1. 查询现有记录
    records = list_records()

    # 2. 需要设置的记录：@ 和 www 都指向服务器IP
    targets = [
        {"sub": "@", "type": "A", "desc": f"{DOMAIN}"},
        {"sub": "www", "type": "A", "desc": f"www.{DOMAIN}"},
    ]

    print(f"\n【绑定 A 记录 -> {SERVER_IP}】")
    for t in targets:
        sub = t["sub"]
        # 查找是否已有同名同类型记录
        existing = [
            r for r in records
            if r["Name"] == sub and r["Type"] == t["type"]
        ]

        if existing:
            r = existing[0]
            if r["Value"] == SERVER_IP:
                print(f"  ⏭️  {t['desc']} 已经指向 {SERVER_IP}，跳过")
            else:
                print(f"  🔄 {t['desc']} 当前指向 {r['Value']}，更新中...")
                modify_record(r["RecordId"], sub, t["type"], SERVER_IP)
        else:
            print(f"  ➕ {t['desc']} 无记录，添加中...")
            add_record(sub, t["type"], SERVER_IP)

    # 3. 最终确认
    print("\n【绑定后的解析记录】")
    list_records()
    print(f"\n🎉 域名绑定完成！")
    print(f"   {DOMAIN} -> {SERVER_IP}")
    print(f"   www.{DOMAIN} -> {SERVER_IP}")
    print(f"\n⏳ DNS 生效可能需要几分钟，请稍后验证。")


if __name__ == "__main__":
    bind_domain()
