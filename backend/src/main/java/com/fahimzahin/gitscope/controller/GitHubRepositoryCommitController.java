package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.dto.RepositoryCommitHistory;
import com.fahimzahin.gitscope.service.GitHubRepositoryCommitService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/github/repositories")
public class GitHubRepositoryCommitController {
    private final GitHubRepositoryCommitService service;

    public GitHubRepositoryCommitController(GitHubRepositoryCommitService service) {
        this.service = service;
    }

    @GetMapping("/{owner}/{repository}/commits")
    public RepositoryCommitHistory history(@PathVariable("owner") String owner, @PathVariable("repository") String repository) {
        return service.getHistory(owner, repository);
    }
}
