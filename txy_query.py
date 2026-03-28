#!/usr/bin/env python3
"""查询腾讯云账号下的域名列表"""

import json
import os

from tencentcloud.common import credential
from tencentcloud.common.profile.client_profile import ClientProfile
from tencentcloud.common.profile.http_profile import HttpProfile
from tencentcloud.dnspod.v20210323 import dnspod_client, models as dnspod_models
from tencentcloud.domain.v20180808 import domain_client, models as domain_models

SECRET_ID = os.environ.get("TXY_SECRETID", "")
SECRET_KEY = os.environ.get("TXY_SECRETKEY", "")

def get_cred():
    return credential.Credential(SECRET_ID, SECRET_KEY)

def query_dnspod_domains():
    """查询 DNSPod 域名解析列表"""
    print("\n【DNSPod 域名解析列表】")
    try:
        cred = get_cred()
        httpProfile = HttpProfile()
        httpProfile.endpoint = "dnspod.tencentcloudapi.com"
        clientProfile = ClientProfile()
        clientProfile.httpProfile = httpProfile
        client = dnspod_client.DnspodClient(cred, "", clientProfile)

        req = dnspod_models.DescribeDomainListRequest()
        req.from_json_string(json.dumps({"Type": "ALL", "Offset": 0, "Limit": 100}))
        resp = client.DescribeDomainList(req)
        data = json.loads(resp.to_json_string())

        domains = data.get("DomainList", [])
        total = data.get("DomainCountInfo", {}).get("AllTotal", len(domains))
        print(f"  共 {total} 个域名:")
        for d in domains:
            name = d.get("Name", "")
            status = d.get("Status", "")
            records = d.get("RecordCount", 0)
            grade = d.get("GradeTitle", "")
            print(f"  - {name}  (状态: {status}, 解析记录数: {records}, 套餐: {grade})")
        return domains
    except Exception as e:
        print(f"  查询失败: {e}")
        return []

def query_registered_domains():
    """查询域名注册列表"""
    print("\n【域名注册列表】")
    try:
        cred = get_cred()
        httpProfile = HttpProfile()
        httpProfile.endpoint = "domain.tencentcloudapi.com"
        clientProfile = ClientProfile()
        clientProfile.httpProfile = httpProfile
        client = domain_client.DomainClient(cred, "", clientProfile)

        req = domain_models.DescribeDomainNameListRequest()
        req.from_json_string(json.dumps({"Offset": 0, "Limit": 100}))
        resp = client.DescribeDomainNameList(req)
        data = json.loads(resp.to_json_string())

        domains = data.get("DomainSet", [])
        total = data.get("TotalCount", len(domains))
        print(f"  共 {total} 个注册域名:")
        for d in domains:
            name = d.get("DomainName", "")
            expire = d.get("ExpirationDate", "")
            buy_status = d.get("BuyStatus", "")
            print(f"  - {name}  (到期: {expire}, 状态: {buy_status})")
        return domains
    except Exception as e:
        print(f"  查询失败: {e}")
        return []

if __name__ == "__main__":
    print("=" * 60)
    print("  腾讯云域名查询")
    print("=" * 60)
    query_dnspod_domains()
    query_registered_domains()
